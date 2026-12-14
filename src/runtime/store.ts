import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { resolve } from "node:path";
import { hashRuntimeEvent } from "./engine";
import type { RuntimeEvent, RuntimeState } from "./types";

export const STORE_VERSION = 1;

export interface StoreManifest {
  storeVersion: number;
  engine: "portzero-runtime";
  runtimeVersion: string;
  protocolVersion: string;
  createdAt: string;
  updatedAt: string;
  tick: number;
  eventCount: number;
  lastEventHash: string;
  snapshotHash: string;
  snapshots: number;
  recoveries: number;
}

export interface RecoveryReport {
  state: RuntimeState;
  recovered: boolean;
  uncommittedEvents: number;
  eventCount: number;
  snapshotHash: string;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function atomicWrite(path: string, content: string): void {
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, path);
}

function appendEvents(path: string, events: RuntimeEvent[]): void {
  if (events.length === 0) return;
  const payload = events.map((event) => JSON.stringify(event)).join("\n") + "\n";
  const descriptor = openSync(path, "a");
  try {
    writeSync(descriptor, payload);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

function readEvents(path: string): RuntimeEvent[] {
  if (!existsSync(path)) return [];
  const content = readFileSync(path, "utf8").trim();
  if (!content) return [];
  return content.split("\n").map((line, index) => {
    try {
      return JSON.parse(line) as RuntimeEvent;
    } catch {
      throw new Error(`Event log line ${index + 1} is not valid JSON.`);
    }
  });
}

function eventChain(events: RuntimeEvent[]): { count: number; hash: string } {
  let hash = "";
  for (const event of events) hash = hashRuntimeEvent(hash, event);
  return { count: events.length, hash };
}

export class RuntimeStore {
  readonly root: string;
  readonly manifestPath: string;
  readonly snapshotPath: string;
  readonly eventsPath: string;

  constructor(root = ".portzero-runtime") {
    this.root = resolve(root);
    this.manifestPath = resolve(this.root, "manifest.json");
    this.snapshotPath = resolve(this.root, "snapshot.json");
    this.eventsPath = resolve(this.root, "events.jsonl");
  }

  reset(): void {
    rmSync(this.root, { recursive: true, force: true });
  }

  initialize(state: RuntimeState, events: RuntimeEvent[]): void {
    mkdirSync(this.root, { recursive: true });
    atomicWrite(this.eventsPath, events.map((event) => JSON.stringify(event)).join("\n") + (events.length ? "\n" : ""));
    this.save(state, 1, 0);
  }

  load(): RuntimeState {
    if (!existsSync(this.snapshotPath)) throw new Error(`No runtime snapshot at ${this.snapshotPath}`);
    return JSON.parse(readFileSync(this.snapshotPath, "utf8")) as RuntimeState;
  }

  append(events: RuntimeEvent[]): void {
    appendEvents(this.eventsPath, events);
  }

  events(): RuntimeEvent[] {
    return readEvents(this.eventsPath);
  }

  save(state: RuntimeState, snapshots?: number, recoveries?: number): StoreManifest {
    mkdirSync(this.root, { recursive: true });
    const previous = this.status();
    const snapshot = JSON.stringify(state, null, 2);
    atomicWrite(this.snapshotPath, snapshot);
    const manifest: StoreManifest = {
      storeVersion: STORE_VERSION,
      engine: "portzero-runtime",
      runtimeVersion: state.version,
      protocolVersion: state.protocolVersion,
      createdAt: previous?.createdAt ?? state.createdAt,
      updatedAt: new Date().toISOString(),
      tick: state.tick,
      eventCount: state.eventCount,
      lastEventHash: state.lastEventHash,
      snapshotHash: sha256(snapshot),
      snapshots: snapshots ?? previous?.snapshots ?? 1,
      recoveries: recoveries ?? previous?.recoveries ?? 0,
    };
    atomicWrite(this.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    return manifest;
  }

  commit(state: RuntimeState, events: RuntimeEvent[]): StoreManifest {
    this.append(events);
    const previous = this.status();
    return this.save(state, (previous?.snapshots ?? 0) + 1);
  }

  status(): StoreManifest | undefined {
    if (!existsSync(this.manifestPath)) return undefined;
    return JSON.parse(readFileSync(this.manifestPath, "utf8")) as StoreManifest;
  }

  recover(): RecoveryReport {
    const state = this.load();
    const storedEvents = readEvents(this.eventsPath);
    const committedCount = Math.min(state.eventCount, storedEvents.length);
    const committed = storedEvents.slice(0, committedCount);
    const chain = eventChain(committed);
    if (chain.count !== state.eventCount || chain.hash !== state.lastEventHash) {
      throw new Error(
        `Event-log integrity check failed: snapshot expects ${state.eventCount}/${state.lastEventHash}, log has ${chain.count}/${chain.hash}.`,
      );
    }
    const uncommitted = storedEvents.length - committedCount;
    if (uncommitted > 0) {
      atomicWrite(
        this.eventsPath,
        committed.map((event) => JSON.stringify(event)).join("\n") + (committed.length ? "\n" : ""),
      );
    }
    state.counters.recoveries += 1;
    state.counters.restarts += 1;
    state.updatedAt = new Date().toISOString();
    const manifest = this.save(state, undefined, (this.status()?.recoveries ?? 0) + 1);
    return {
      state,
      recovered: true,
      uncommittedEvents: uncommitted,
      eventCount: state.eventCount,
      snapshotHash: manifest.snapshotHash,
    };
  }

  verify(): { ok: boolean; eventCount: number; lastEventHash: string; snapshotHash: string } {
    const state = this.load();
    const events = readEvents(this.eventsPath);
    const chain = eventChain(events);
    const ok = chain.count === state.eventCount && chain.hash === state.lastEventHash;
    return {
      ok,
      eventCount: chain.count,
      lastEventHash: chain.hash,
      snapshotHash: this.status()?.snapshotHash ?? "",
    };
  }
}
