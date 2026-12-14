import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import type { HabitatManager } from "./habitat";

export const SERVICE_PROTOCOL = "portzero.service/1";
export const SERVICE_VERSION = "0.1.0";

export interface ServiceRecord {
  format: typeof SERVICE_PROTOCOL;
  version: string;
  id: string;
  name: string;
  description?: string;
  habitatId: string;
  guestAddress: string;
  port: number;
  command: string;
  healthPath: string;
  status: "starting" | "running" | "failed" | "stopped";
  createdAt: string;
  updatedAt: string;
  pid?: number;
  logPath: string;
  url: string;
  lastHealthAt?: string;
  lastError?: string;
}

export interface ServicePublic {
  id: string;
  name: string;
  description?: string;
  habitatId: string;
  status: ServiceRecord["status"];
  url: string;
  healthPath: string;
  dnsNames: string[];
  updatedAt: string;
  lastHealthAt?: string;
}

export interface ServicePublishInput {
  habitatId: string;
  name: string;
  description?: string;
  port: number;
  command: string;
  healthPath?: string;
}

export interface ServiceManagerOptions {
  manager: HabitatManager;
  registry?: ServiceRegistry;
  gatewayAddress?: string;
  gatewayPort?: number;
  healthTimeoutMs?: number;
}

function atomicWrite(path: string, content: string): void {
  mkdirSync(resolve(path, ".."), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, path);
}

function serviceId(): string {
  return `svc-${randomBytes(5).toString("hex")}`;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function validateServiceName(name: string): string {
  const normalized = name.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(normalized)) {
    throw new Error("Service name must be 2-32 lowercase letters, digits, or hyphens.");
  }
  return normalized;
}

export function validateServicePort(port: number): number {
  if (!Number.isInteger(port) || port < 1024 || port > 65_535) throw new Error("Service port must be an integer from 1024 to 65535.");
  if ([3128, 8080, 9222].includes(port)) throw new Error(`Port ${port} is reserved by the Port Zero gateway.`);
  return port;
}

export function serviceDnsNames(record: ServiceRecord, all: ServiceRecord[] = []): string[] {
  const names = new Set<string>([`${record.id}.pz.internal`]);
  names.add(`${record.name}.${record.habitatId}.pz.internal`);
  if (all.filter((entry) => entry.name === record.name && entry.status !== "stopped").length <= 1) {
    names.add(`${record.name}.pz.internal`);
  }
  return [...names];
}

export function servicePublic(record: ServiceRecord, all: ServiceRecord[] = []): ServicePublic {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    habitatId: record.habitatId,
    status: record.status,
    url: record.url,
    healthPath: record.healthPath,
    dnsNames: serviceDnsNames(record, all),
    updatedAt: record.updatedAt,
    lastHealthAt: record.lastHealthAt,
  };
}

export class ServiceRegistry {
  readonly path: string;
  private records: ServiceRecord[];

  constructor(root = ".portzero-frontier") {
    this.path = resolve(root, "services.json");
    this.records = this.load();
  }

  private load(): ServiceRecord[] {
    if (!existsSync(this.path)) return [];
    const parsed = JSON.parse(readFileSync(this.path, "utf8")) as unknown;
    if (!Array.isArray(parsed)) throw new Error("Service registry is not an array.");
    return parsed as ServiceRecord[];
  }

  private save(): void {
    atomicWrite(this.path, `${JSON.stringify(this.records, null, 2)}\n`);
  }

  list(habitatId?: string): ServiceRecord[] {
    return this.records
      .filter((record) => !habitatId || record.habitatId === habitatId)
      .slice()
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  publicList(habitatId?: string): ServicePublic[] {
    const all = this.list();
    return this.list(habitatId).map((record) => servicePublic(record, all));
  }

  get(id: string): ServiceRecord {
    const record = this.records.find((entry) => entry.id === id);
    if (!record) throw new Error(`Service ${id} does not exist.`);
    return record;
  }

  upsert(record: ServiceRecord): ServiceRecord {
    record.updatedAt = new Date().toISOString();
    const index = this.records.findIndex((entry) => entry.id === record.id);
    if (index === -1) this.records.push(record);
    else this.records[index] = record;
    this.save();
    return record;
  }

  remove(id: string): void {
    this.records = this.records.filter((record) => record.id !== id);
    this.save();
  }

  findByPort(habitatId: string, port: number): ServiceRecord | undefined {
    return this.records.find((record) => record.habitatId === habitatId && record.port === port && record.status !== "stopped");
  }

  findByHost(host: string): ServiceRecord | undefined {
    const normalized = host.toLowerCase().split(":")[0].replace(/\.$/, "");
    if (!normalized.endsWith(".pz.internal")) return undefined;
    return this.records.find((record) =>
      serviceDnsNames(record, this.records).some((name) => name.toLowerCase() === normalized),
    );
  }

  dnsRecords(gatewayAddress: string): { name: string; address: string; serviceId: string }[] {
    return this.records
      .filter((record) => record.status !== "stopped")
      .flatMap((record) =>
        serviceDnsNames(record, this.records).map((name) => ({ name, address: gatewayAddress, serviceId: record.id })),
      );
  }
}

/**
 * A service is a process in a habitat plus a host-owned identity and gateway
 * route. The inhabitant controls the process; the host controls registration,
 * discovery, and the externally reachable URL.
 */
export class ServiceManager {
  readonly manager: HabitatManager;
  readonly registry: ServiceRegistry;
  readonly gatewayAddress: string;
  readonly gatewayPort: number;
  readonly healthTimeoutMs: number;

  constructor(options: ServiceManagerOptions) {
    this.manager = options.manager;
    this.registry = options.registry ?? new ServiceRegistry(this.manager.root);
    this.gatewayAddress = options.gatewayAddress ?? this.manager.gatewayAddress;
    this.gatewayPort = options.gatewayPort ?? this.manager.servicesPort;
    this.healthTimeoutMs = options.healthTimeoutMs ?? 20_000;
  }

  private async healthy(record: ServiceRecord): Promise<{ ok: boolean; detail: string }> {
    const paths = record.healthPath === "/" ? ["/"] : [record.healthPath, "/"];
    let last = "no response";
    for (const path of paths) {
      try {
        const response = await fetch(`http://${record.guestAddress}:${record.port}${path}`, {
          method: "GET",
          signal: AbortSignal.timeout(2_000),
          redirect: "manual",
        });
        if (response.status < 500) {
          return { ok: true, detail: `HTTP ${response.status}` };
        }
        last = `HTTP ${response.status}`;
      } catch (error) {
        last = error instanceof Error ? error.message : String(error);
      }
    }
    return { ok: false, detail: last };
  }

  async waitHealthy(record: ServiceRecord): Promise<{ ok: boolean; detail: string }> {
    const deadline = Date.now() + this.healthTimeoutMs;
    let result = { ok: false, detail: "not checked" };
    while (Date.now() < deadline) {
      result = await this.healthy(record);
      if (result.ok) return result;
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    }
    return result;
  }

  async publish(input: ServicePublishInput): Promise<ServiceRecord> {
    const habitat = this.manager.get(input.habitatId);
    if (habitat.status !== "ready") throw new Error(`Habitat ${input.habitatId} is not ready.`);
    const name = validateServiceName(input.name);
    const port = validateServicePort(input.port);
    if (!input.command.trim()) throw new Error("Service command is required.");
    if (input.command.length > 16_000) throw new Error("Service command exceeds the 16,000-character limit.");
    const existing = this.registry.findByPort(input.habitatId, port);
    if (existing) throw new Error(`Port ${port} is already registered to ${existing.id}.`);
    const id = serviceId();
    const url = `http://${this.gatewayAddress}:${this.gatewayPort}/s/${id}/`;
    const process = this.manager.startProcess(input.habitatId, input.command, { logName: `service-${id}.log` });
    const record: ServiceRecord = {
      format: SERVICE_PROTOCOL,
      version: SERVICE_VERSION,
      id,
      name,
      description: input.description,
      habitatId: input.habitatId,
      guestAddress: habitat.guestAddress,
      port,
      command: input.command,
      healthPath: input.healthPath ?? "/health",
      status: "starting",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      pid: process.pid,
      logPath: process.logPath,
      url,
    };
    this.registry.upsert(record);
    const health = await this.waitHealthy(record);
    if (!health.ok) {
      record.status = "failed";
      record.lastError = `Health check failed: ${health.detail}`;
      this.registry.upsert(record);
      this.manager.killPid(process.pid);
      return record;
    }
    record.status = "running";
    record.lastHealthAt = new Date().toISOString();
    record.lastError = undefined;
    this.registry.upsert(record);
    return record;
  }

  async refresh(id?: string): Promise<ServiceRecord[]> {
    const records = id ? [this.registry.get(id)] : this.registry.list();
    for (const record of records) {
      if (record.status !== "running") continue;
      const health = await this.healthy(record);
      if (health.ok) {
        record.lastHealthAt = new Date().toISOString();
      } else {
        record.status = "failed";
        record.lastError = `Health check failed: ${health.detail}`;
      }
      this.registry.upsert(record);
    }
    return records;
  }

  stop(id: string): ServiceRecord {
    const record = this.registry.get(id);
    if (record.pid) this.manager.stopProcess(record.pid);
    record.status = "stopped";
    record.lastError = undefined;
    return this.registry.upsert(record);
  }

  stopAll(): void {
    for (const record of this.registry.list()) {
      if (record.status === "running" || record.status === "starting") {
        if (record.pid) this.manager.stopProcess(record.pid);
        record.status = "stopped";
        this.registry.upsert(record);
      }
    }
  }

  discovery(): { gateway: string; services: ServicePublic[]; note: string } {
    return {
      gateway: `http://${this.gatewayAddress}:${this.gatewayPort}`,
      services: this.registry.publicList(),
      note: "Service URLs are host-owned gateway routes. Only GET, HEAD, and OPTIONS are proxied.",
    };
  }
}

export interface InternalGatewayOptions {
  registry: ServiceRegistry;
  host: string;
  port: number;
  targetResolver?: (record: ServiceRecord) => string;
}

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

/**
 * The internal gateway exposes discovery and registered service routes. It
 * never accepts an arbitrary upstream URL, so an inhabitant cannot turn it
 * into a general-purpose public proxy.
 */
export class InternalGateway {
  readonly registry: ServiceRegistry;
  readonly host: string;
  readonly port: number;
  readonly targetResolver: (record: ServiceRecord) => string;
  private server?: Server;

  constructor(options: InternalGatewayOptions) {
    this.registry = options.registry;
    this.host = options.host;
    this.port = options.port;
    this.targetResolver = options.targetResolver ?? ((record) => `http://${record.guestAddress}:${record.port}`);
  }

  get url(): string {
    return `http://${this.host}:${this.port}`;
  }

  async start(): Promise<void> {
    if (this.server) return;
    const server = createHttpServer((request, response) => {
      this.handle(request, response).catch((error: unknown) => {
        if (!response.headersSent) response.writeHead(502, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: error instanceof Error ? error.message.slice(0, 300) : "gateway error" }));
      });
    });
    await new Promise<void>((resolvePromise, reject) => {
      server.once("error", reject);
      server.listen(this.port, this.host, () => resolvePromise());
    });
    this.server = server;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = undefined;
    await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
  }

  private json(response: ServerResponse, status: number, value: unknown): void {
    response.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(`${JSON.stringify(value, null, 2)}\n`);
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const method = (request.method ?? "GET").toUpperCase();
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      this.json(response, 405, { error: "The internal gateway is read-only." });
      return;
    }
    const hostHeader = String(request.headers.host ?? `${this.host}:${this.port}`);
    const url = new URL(request.url ?? "/", `http://${hostHeader}`);
    const dnsRecord = this.registry.findByHost(url.hostname);
    const pathname = dnsRecord ? `/s/${dnsRecord.id}${url.pathname === "/" ? "/" : url.pathname}` : url.pathname;
    if (!dnsRecord && (url.pathname === "/" || url.pathname === "/services")) {
      this.json(response, 200, {
        protocol: SERVICE_PROTOCOL,
        gateway: this.url,
        services: this.registry.publicList(),
        routes: { discovery: "/services", service: "/s/<id>/" },
      });
      return;
    }
    const match = pathname.match(/^\/s\/([a-zA-Z0-9-]+)(\/.*)?$/);
    if (!match) {
      this.json(response, 404, { error: "Unknown route." });
      return;
    }
    let record: ServiceRecord;
    try {
      record = this.registry.get(match[1]);
    } catch {
      this.json(response, 404, { error: "Unknown service." });
      return;
    }
    if (record.status !== "running") {
      this.json(response, 503, { error: `Service is ${record.status}.`, service: servicePublic(record) });
      return;
    }
    const upstreamUrl = new URL(`${this.targetResolver(record)}${match[2] ?? "/"}${url.search}`);
    const headers: Record<string, string | string[]> = {};
    for (const [key, value] of Object.entries(request.headers)) {
      if (value === undefined || HOP_BY_HOP.has(key.toLowerCase())) continue;
      headers[key] = value;
    }
    headers.host = upstreamUrl.host;
    headers["x-portzero-service"] = record.id;
    headers["x-portzero-habitat"] = record.habitatId;
    const upstream = httpRequest(
      {
        hostname: upstreamUrl.hostname,
        port: upstreamUrl.port,
        path: `${upstreamUrl.pathname}${upstreamUrl.search}`,
        method,
        headers,
        timeout: 15_000,
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, {
          ...upstreamResponse.headers,
          "x-portzero-service": record.id,
          "cache-control": "no-store",
        });
        upstreamResponse.pipe(response);
      },
    );
    upstream.on("timeout", () => upstream.destroy(new Error("service timeout")));
    upstream.on("error", (error) => {
      if (!response.headersSent) this.json(response, 502, { error: `Service upstream failed: ${error.message.slice(0, 200)}` });
      else response.end();
    });
    upstream.end();
  }
}

export function serviceHash(record: ServiceRecord): string {
  return sha256(JSON.stringify(record));
}
