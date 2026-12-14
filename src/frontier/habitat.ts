import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import {
  chownSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { isIP } from "node:net";

export const HABITAT_VERSION = "0.1.0";
export const HABITAT_PROTOCOL = "portzero.habitat/1";

export interface HabitatLimits {
  memoryBytes: number;
  processes: number;
  fileDescriptors: number;
  commandTimeoutMs: number;
  browserTimeoutMs: number;
  maxOutputBytes: number;
  workspaceBytes: number;
}

export const DEFAULT_HABITAT_LIMITS: HabitatLimits = {
  memoryBytes: 6 * 1024 * 1024 * 1024,
  processes: 2048,
  fileDescriptors: 4096,
  commandTimeoutMs: 120_000,
  browserTimeoutMs: 45_000,
  maxOutputBytes: 512 * 1024,
  workspaceBytes: 2 * 1024 * 1024 * 1024,
};

export interface HabitatRecord {
  format: typeof HABITAT_PROTOCOL;
  version: string;
  id: string;
  inhabitantId: string;
  createdAt: string;
  updatedAt: string;
  workspace: string;
  shared: string;
  netns: string;
  hostInterface: string;
  guestInterface: string;
  hostAddress: string;
  guestAddress: string;
  gatewayAddress: string;
  addressIndex: number;
  browserPort: number;
  cgroupPath?: string;
  status: "provisioning" | "ready" | "stopped" | "failed";
  limits: HabitatLimits;
  lastError?: string;
}

export interface HabitatCommandResult {
  command: string;
  exitCode: number;
  signal?: string;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  truncated: boolean;
}

export interface HabitatProcess {
  pid: number;
  logPath: string;
  startedAt: string;
}

export interface HabitatManagerOptions {
  root?: string;
  limits?: Partial<HabitatLimits>;
  gatewayAddress?: string;
  subnet?: string;
  egressPort?: number;
  servicesPort?: number;
  habitatUid?: number;
  habitatGid?: number;
  nodeRuntime?: string;
  bwrapPath?: string;
  chromiumPath?: string;
  networkEnabled?: boolean;
  uplink?: string;
}

export interface HabitatPrerequisites {
  ok: boolean;
  checks: { name: string; ok: boolean; detail: string }[];
}

export interface HabitatStatus {
  record: HabitatRecord;
  netnsPresent: boolean;
  workspacePresent: boolean;
  workspaceBytes: number;
  alive: boolean;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function atomicWrite(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, path);
}

export function validateHabitatId(id: string): string {
  const normalized = id.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(normalized)) {
    throw new Error("Habitat ID must be 2-32 lowercase letters, digits, or hyphens and may not start or end with a hyphen.");
  }
  return normalized;
}

export function interfaceNames(id: string): { host: string; guest: string } {
  const token = sha256(validateHabitatId(id)).slice(0, 8);
  return { host: `pzh${token}`, guest: `pzg${token}` };
}

export function habitatAddresses(index: number): { host: string; guest: string; gateway: string } {
  if (!Number.isInteger(index) || index < 2 || index > 254) throw new Error("Habitat address index must be between 2 and 254.");
  return {
    host: `10.200.${index}.1`,
    guest: `10.200.${index}.2`,
    gateway: "10.200.0.1",
  };
}

export function allocateAddressIndex(used: number[]): number {
  const occupied = new Set(used);
  for (let index = 2; index <= 254; index += 1) {
    if (!occupied.has(index)) return index;
  }
  throw new Error("No habitat addresses remain in 10.200.2.0/24 through 10.200.254.0/24.");
}

export function buildBwrapArgs(
  record: Pick<HabitatRecord, "id" | "workspace" | "shared" | "gatewayAddress" | "browserPort">,
  command: string,
  options: { nodeRuntime?: string; uid?: number; gid?: number; networkEnabled?: boolean; limits?: Partial<HabitatLimits> } = {},
): string[] {
  const nodeRuntime = options.nodeRuntime ?? "/opt/portzero-runtime/node";
  const uid = options.uid ?? 1000;
  const gid = options.gid ?? 1000;
  const networkEnabled = options.networkEnabled ?? true;
  const gateway = record.gatewayAddress;
  const proxy = `http://${gateway}:3128`;
  const args = [
    "--die-with-parent",
    "--new-session",
    "--unshare-user",
    "--unshare-pid",
    "--unshare-ipc",
    "--unshare-uts",
    "--cap-drop",
    "ALL",
    "--hostname",
    `habitat-${record.id}`,
    "--ro-bind",
    "/usr",
    "/usr",
    "--ro-bind",
    "/etc",
    "/etc",
    ...(existsSync(resolve(record.workspace, ".pz-resolv.conf"))
      ? ["--ro-bind", resolve(record.workspace, ".pz-resolv.conf"), "/etc/resolv.conf"]
      : []),
    "--ro-bind",
    nodeRuntime,
    "/opt/node",
    "--symlink",
    "usr/bin",
    "/bin",
    "--symlink",
    "usr/sbin",
    "/sbin",
    "--symlink",
    "usr/lib",
    "/lib",
    "--symlink",
    "usr/lib64",
    "/lib64",
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--tmpfs",
    "/tmp",
    "--tmpfs",
    "/dev/shm",
    "--tmpfs",
    "/run",
    "--bind",
    record.workspace,
    "/workspace",
    "--bind",
    record.shared,
    "/shared",
    "--chdir",
    "/workspace",
    "--clearenv",
    "--setenv",
    "HOME",
    "/workspace",
    "--setenv",
    "USER",
    `pz-${record.id}`,
    "--setenv",
    "LOGNAME",
    `pz-${record.id}`,
    "--setenv",
    "UID",
    String(uid),
    "--setenv",
    "GID",
    String(gid),
    "--setenv",
    "PATH",
    "/opt/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    "--setenv",
    "TERM",
    "xterm-256color",
    "--setenv",
    "LANG",
    "C.UTF-8",
    "--setenv",
    "TZ",
    "UTC",
    "--setenv",
    "TMPDIR",
    "/tmp",
    "--setenv",
    "HTTP_PROXY",
    proxy,
    "--setenv",
    "HTTPS_PROXY",
    proxy,
    "--setenv",
    "ALL_PROXY",
    proxy,
    "--setenv",
    "NO_PROXY",
    "127.0.0.1,localhost,10.200.0.0/16",
    "--setenv",
    "PORTZERO_GATEWAY",
    `http://${gateway}:8080`,
    "--setenv",
    "PORTZERO_BROWSER_PORT",
    String(record.browserPort),
  ];
  if (!networkEnabled) args.push("--unshare-net");
  args.push("--", "/bin/bash", "-lc", command);
  return args;
}

export function buildHabitatArgv(
  record: Pick<HabitatRecord, "id" | "workspace" | "shared" | "gatewayAddress" | "browserPort" | "netns" | "limits">,
  command: string,
  options: {
    nodeRuntime?: string;
    uid?: number;
    gid?: number;
    networkEnabled?: boolean;
    timeoutMs?: number;
    cpuSeconds?: number | null;
    cgroupPath?: string;
    root?: boolean;
  } = {},
): string[] {
  const limits = { ...DEFAULT_HABITAT_LIMITS, ...record.limits, ...(options.timeoutMs ? { commandTimeoutMs: options.timeoutMs } : {}) };
  const bwrap = buildBwrapArgs(record, command, {
    nodeRuntime: options.nodeRuntime,
    uid: options.uid,
    gid: options.gid,
    networkEnabled: options.networkEnabled,
    limits,
  });
  const prefix = options.root ? [] : ["sudo", "-n"];
  const base = [
    "ip",
    "netns",
    "exec",
    record.netns,
    "setpriv",
    `--reuid=${options.uid ?? 1000}`,
    `--regid=${options.gid ?? 1000}`,
    "--init-groups",
    "prlimit",
    `--nproc=${limits.processes}`,
    `--nofile=${limits.fileDescriptors}`,
    `--core=0`,
    `--fsize=${Math.max(64 * 1024 * 1024, limits.workspaceBytes)}`,
  ];
  if (options.cpuSeconds !== null) {
    base.push(`--cpu=${options.cpuSeconds ?? Math.max(30, Math.ceil(limits.commandTimeoutMs / 1000) + 30)}`);
  }
  base.push("--", "bwrap", ...bwrap);
  if (!options.cgroupPath) return [...prefix, ...base];
  const cgroupCommand = `echo $$ > ${JSON.stringify(options.cgroupPath + "/cgroup.procs")}; exec "$@"`;
  const wrapped = ["sh", "-c", cgroupCommand, "sh", ...base];
  return [...prefix, ...wrapped];
}

function runSync(argv: string[], options: { timeout?: number } = {}): { ok: boolean; stdout: string; stderr: string; status: number | null } {
  const result = spawnSync(argv[0], argv.slice(1), {
    encoding: "utf8",
    timeout: options.timeout ?? 20_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return {
    ok: result.status === 0,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? result.error?.message ?? "",
    status: result.status,
  };
}

function directoryBytes(path: string): number {
  if (!existsSync(path)) return 0;
  let total = 0;
  const stack = [path];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const target = resolve(current, entry);
      try {
        const info = statSync(target);
        if (info.isDirectory()) stack.push(target);
        else total += info.size;
      } catch {
        // A file may disappear while the snapshot is taken.
      }
    }
  }
  return total;
}

function redact(value: string): string {
  return value
    .replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
}

/**
 * A habitat is a real Linux namespace plus a bubblewrap root, not a simulated
 * terminal. The manager owns the network and process boundaries; inhabitants
 * never receive CAP_NET_ADMIN, host mounts, host environment, or the host's
 * home directory.
 */
export class HabitatManager {
  readonly root: string;
  readonly recordsDir: string;
  readonly shared: string;
  readonly gatewayAddress: string;
  readonly subnet: string;
  readonly egressPort: number;
  readonly servicesPort: number;
  readonly habitatUid: number;
  readonly habitatGid: number;
  readonly nodeRuntime: string;
  readonly bwrapPath: string;
  readonly chromiumPath: string;
  readonly networkEnabled: boolean;
  readonly uplink?: string;
  readonly limits: HabitatLimits;

  constructor(options: HabitatManagerOptions = {}) {
    this.root = resolve(options.root ?? ".portzero-frontier");
    this.recordsDir = resolve(this.root, "habitats");
    this.shared = resolve(this.root, "shared");
    this.gatewayAddress = options.gatewayAddress ?? "10.200.0.1";
    this.subnet = options.subnet ?? "10.200.0.0/16";
    this.egressPort = options.egressPort ?? 3128;
    this.servicesPort = options.servicesPort ?? 8080;
    this.habitatUid = options.habitatUid ?? 1000;
    this.habitatGid = options.habitatGid ?? 1000;
    this.nodeRuntime = options.nodeRuntime ?? "/opt/portzero-runtime/node";
    this.bwrapPath = options.bwrapPath ?? "/usr/bin/bwrap";
    this.chromiumPath = options.chromiumPath ?? (existsSync("/usr/lib/chromium/chromium") ? "/usr/lib/chromium/chromium" : "/usr/bin/chromium");
    this.networkEnabled = options.networkEnabled ?? true;
    this.uplink = options.uplink;
    this.limits = { ...DEFAULT_HABITAT_LIMITS, ...options.limits };
  }

  private recordPath(id: string): string {
    return resolve(this.recordsDir, `${validateHabitatId(id)}.json`);
  }

  private loadRecord(id: string): HabitatRecord | undefined {
    const path = this.recordPath(id);
    if (!existsSync(path)) return undefined;
    return JSON.parse(readFileSync(path, "utf8")) as HabitatRecord;
  }

  private saveRecord(record: HabitatRecord): HabitatRecord {
    record.updatedAt = new Date().toISOString();
    atomicWrite(this.recordPath(record.id), `${JSON.stringify(record, null, 2)}\n`);
    return record;
  }

  list(): HabitatRecord[] {
    if (!existsSync(this.recordsDir)) return [];
    return readdirSync(this.recordsDir)
      .filter((file) => file.endsWith(".json"))
      .map((file) => JSON.parse(readFileSync(resolve(this.recordsDir, file), "utf8")) as HabitatRecord)
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  get(id: string): HabitatRecord {
    const record = this.loadRecord(id);
    if (!record) throw new Error(`Habitat ${id} does not exist.`);
    return record;
  }

  prerequisites(): HabitatPrerequisites {
    const checks: { name: string; ok: boolean; detail: string }[] = [];
    const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });
    add("bubblewrap", existsSync(this.bwrapPath), this.bwrapPath);
    add("node-runtime", existsSync(resolve(this.nodeRuntime, "bin/node")), this.nodeRuntime);
    add("chromium", existsSync(this.chromiumPath), this.chromiumPath);
    for (const binary of ["ip", "iptables", "setpriv", "prlimit", "sudo"]) {
      const result = runSync(["sh", "-c", `command -v ${binary}`], { timeout: 3_000 });
      add(binary, result.ok, result.ok ? result.stdout.trim() : "missing");
    }
    const root = process.getuid?.() === 0;
    if (!root) {
      const sudo = runSync(["sudo", "-n", "true"], { timeout: 3_000 });
      add("passwordless-sudo", sudo.ok, sudo.ok ? "available" : "required for netns, firewall, and NAT");
    } else {
      add("root", true, "running as root");
    }
    return { ok: checks.every((check) => check.ok), checks };
  }

  private privileged(argv: string[]): string[] {
    return process.getuid?.() === 0 ? argv : ["sudo", "-n", ...argv];
  }

  private runPrivileged(argv: string[]): void {
    const result = runSync(this.privileged(argv), { timeout: 30_000 });
    if (!result.ok) {
      throw new Error(`Privileged command failed: ${argv.join(" ")}\n${redact(result.stderr).trim().slice(0, 800)}`);
    }
  }

  private uplinkInterface(): string {
    if (this.uplink) return this.uplink;
    const result = runSync(["ip", "route", "show", "default"], { timeout: 5_000 });
    const match = result.stdout.match(/\bdev\s+(\S+)/);
    return match?.[1] ?? "eth0";
  }

  ensureHostNetwork(): void {
    if (!this.networkEnabled) return;
    const uplink = this.uplinkInterface();
    // The sandbox kernel does not expose the dummy-device module. A /32
    // address on loopback is a local host address, so guest traffic routed to
    // the gateway is delivered locally without exposing it on the uplink.
    this.runPrivileged(["ip", "addr", "replace", `${this.gatewayAddress}/32`, "dev", "lo"]);
    this.runPrivileged(["sysctl", "-w", "net.ipv4.ip_forward=1"]);
    const ensureIptables = (args: string[]) => {
      const table = args[0] === "-t" ? args.slice(0, 2) : [];
      const rest = args.slice(table.length);
      if (runSync(this.privileged(["iptables", ...table, "-C", ...rest]), { timeout: 5_000 }).ok) return;
      this.runPrivileged(["iptables", ...table, "-A", ...rest]);
    };
    ensureIptables(["-t", "nat", "POSTROUTING", "-s", this.subnet, "-o", uplink, "-j", "MASQUERADE"]);
    ensureIptables(["FORWARD", "-s", this.subnet, "-o", uplink, "-j", "ACCEPT"]);
    ensureIptables([
      "FORWARD",
      "-d",
      this.subnet,
      "-i",
      uplink,
      "-m",
      "conntrack",
      "--ctstate",
      "RELATED,ESTABLISHED",
      "-j",
      "ACCEPT",
    ]);
  }

  private netnsExists(netns: string): boolean {
    return runSync(this.privileged(["ip", "netns", "list"]), { timeout: 5_000 }).stdout.split("\n").some((line) => line.trim() === netns || line.trim().startsWith(`${netns} `));
  }

  private setupNetwork(record: HabitatRecord): void {
    if (this.netnsExists(record.netns)) {
      this.runPrivileged(["ip", "netns", "del", record.netns]);
    }
    this.runPrivileged(["ip", "netns", "add", record.netns]);
    if (!this.networkEnabled) return;
    this.ensureHostNetwork();
    if (runSync(["ip", "link", "show", record.hostInterface], { timeout: 5_000 }).ok) {
      this.runPrivileged(["ip", "link", "del", record.hostInterface]);
    }
    this.runPrivileged(["ip", "link", "add", record.hostInterface, "type", "veth", "peer", "name", record.guestInterface]);
    this.runPrivileged(["ip", "link", "set", record.guestInterface, "netns", record.netns]);
    this.runPrivileged(["ip", "addr", "replace", `${record.hostAddress}/24`, "dev", record.hostInterface]);
    this.runPrivileged(["ip", "link", "set", record.hostInterface, "up"]);
    this.runPrivileged(["ip", "netns", "exec", record.netns, "ip", "link", "set", "lo", "up"]);
    this.runPrivileged(["ip", "netns", "exec", record.netns, "ip", "link", "set", record.guestInterface, "name", "eth0"]);
    this.runPrivileged(["ip", "netns", "exec", record.netns, "ip", "addr", "add", `${record.guestAddress}/24`, "dev", "eth0"]);
    this.runPrivileged(["ip", "netns", "exec", record.netns, "ip", "link", "set", "eth0", "up"]);
    this.runPrivileged(["ip", "netns", "exec", record.netns, "ip", "route", "add", "default", "via", record.hostAddress]);
    const firewall: string[][] = [
      ["-F"],
      ["-X"],
      ["-P", "INPUT", "DROP"],
      ["-P", "FORWARD", "DROP"],
      ["-P", "OUTPUT", "DROP"],
      ["-A", "INPUT", "-i", "lo", "-j", "ACCEPT"],
      ["-A", "OUTPUT", "-o", "lo", "-j", "ACCEPT"],
      ["-A", "INPUT", "-m", "conntrack", "--ctstate", "ESTABLISHED,RELATED", "-j", "ACCEPT"],
      ["-A", "OUTPUT", "-m", "conntrack", "--ctstate", "ESTABLISHED,RELATED", "-j", "ACCEPT"],
      ["-A", "INPUT", "-p", "tcp", "--dport", String(record.browserPort), "-s", record.hostAddress, "-j", "ACCEPT"],
      ["-A", "INPUT", "-p", "tcp", "--dport", String(record.browserPort), "-s", this.gatewayAddress, "-j", "ACCEPT"],
      ["-A", "INPUT", "-p", "tcp", "--dport", String(record.browserPort), "-j", "DROP"],
      ["-A", "INPUT", "-s", this.subnet, "-j", "ACCEPT"],
      ["-A", "OUTPUT", "-d", this.subnet, "-j", "ACCEPT"],
    ];
    for (const rule of firewall) {
      this.runPrivileged(["ip", "netns", "exec", record.netns, "iptables", ...rule]);
    }
  }

  private ensureCgroup(record: HabitatRecord): void {
    if (!record.cgroupPath) return;
    const parent = resolve("/sys/fs/cgroup/portzero");
    try {
      this.runPrivileged(["mkdir", "-p", parent]);
      this.runPrivileged(["sh", "-c", `mkdir -p ${JSON.stringify(record.cgroupPath)}`]);
      this.runPrivileged(["sh", "-c", `printf '+memory +pids +cpu' > ${JSON.stringify(parent + "/cgroup.subtree_control")} 2>/dev/null || true`]);
      this.runPrivileged(["sh", "-c", `printf '${record.limits.memoryBytes}' > ${JSON.stringify(record.cgroupPath + "/memory.max")}`]);
      this.runPrivileged(["sh", "-c", `printf '0' > ${JSON.stringify(record.cgroupPath + "/memory.swap.max")}`]);
      this.runPrivileged(["sh", "-c", `printf '${record.limits.processes}' > ${JSON.stringify(record.cgroupPath + "/pids.max")}`]);
      this.runPrivileged(["sh", "-c", `printf '200000 100000' > ${JSON.stringify(record.cgroupPath + "/cpu.max")}`]);
    } catch (error) {
      record.cgroupPath = undefined;
      record.lastError = `cgroup limits unavailable: ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`;
    }
  }

  create(id: string, inhabitantId = id): HabitatRecord {
    const normalized = validateHabitatId(id);
    const existing = this.loadRecord(normalized);
    // A ready habitat with a live namespace is already the durable object the
    // inhabitant owns. Re-running create must not tear down its processes,
    // services, browser session, or network identity.
    if (existing?.status === "ready" && this.netnsExists(existing.netns)) {
      writeFileSync(
        resolve(existing.workspace, ".pz-resolv.conf"),
        `# Generated by Port Zero. The internal DNS answers *.pz.internal only.\nnameserver ${existing.gatewayAddress}\nsearch pz.internal\noptions ndots:1 timeout:1 attempts:1\n`,
        "utf8",
      );
      return existing;
    }
    const used = this.list().filter((record) => record.id !== normalized).map((record) => record.addressIndex);
    const addressIndex = existing?.addressIndex ?? allocateAddressIndex(used);
    const addresses = habitatAddresses(addressIndex);
    const names = interfaceNames(normalized);
    const workspace = resolve(this.recordsDir, normalized, "workspace");
    mkdirSync(workspace, { recursive: true });
    writeFileSync(
      resolve(workspace, ".pz-resolv.conf"),
      `# Generated by Port Zero. The internal DNS answers *.pz.internal only.\nnameserver ${addresses.gateway}\nsearch pz.internal\noptions ndots:1 timeout:1 attempts:1\n`,
      "utf8",
    );
    mkdirSync(resolve(this.recordsDir, normalized, "logs"), { recursive: true });
    mkdirSync(resolve(this.recordsDir, normalized, "evidence"), { recursive: true });
    mkdirSync(this.shared, { recursive: true });
    chownSync(resolve(this.recordsDir, normalized), this.habitatUid, this.habitatGid);
    chownSync(workspace, this.habitatUid, this.habitatGid);
    chownSync(resolve(this.recordsDir, normalized, "logs"), this.habitatUid, this.habitatGid);
    chownSync(this.shared, this.habitatUid, this.habitatGid);
    const record: HabitatRecord = existing ?? {
      format: HABITAT_PROTOCOL,
      version: HABITAT_VERSION,
      id: normalized,
      inhabitantId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      workspace,
      shared: this.shared,
      netns: `pz-${normalized}`,
      hostInterface: names.host,
      guestInterface: names.guest,
      hostAddress: addresses.host,
      guestAddress: addresses.guest,
      gatewayAddress: addresses.gateway,
      addressIndex,
      browserPort: 9222,
      cgroupPath: resolve("/sys/fs/cgroup/portzero", normalized),
      status: "provisioning",
      limits: this.limits,
    };
    record.status = "provisioning";
    record.limits = this.limits;
    record.cgroupPath = record.cgroupPath ?? resolve("/sys/fs/cgroup/portzero", normalized);
    record.lastError = undefined;
    this.saveRecord(record);
    try {
      this.setupNetwork(record);
      this.ensureCgroup(record);
      record.status = "ready";
      return this.saveRecord(record);
    } catch (error) {
      record.status = "failed";
      record.lastError = error instanceof Error ? error.message.slice(0, 1000) : String(error);
      this.saveRecord(record);
      throw error;
    }
  }

  status(id: string): HabitatStatus {
    const record = this.get(id);
    const netnsPresent = this.netnsExists(record.netns);
    const workspacePresent = existsSync(record.workspace);
    return {
      record,
      netnsPresent,
      workspacePresent,
      workspaceBytes: directoryBytes(record.workspace),
      alive: record.status === "ready" && netnsPresent,
    };
  }

  async exec(id: string, command: string, options: { timeoutMs?: number } = {}): Promise<HabitatCommandResult> {
    const record = this.get(id);
    if (record.status !== "ready") throw new Error(`Habitat ${id} is ${record.status}; cannot execute a command.`);
    if (!command.trim()) throw new Error("Command is required.");
    if (command.length > 16_000) throw new Error("Command exceeds the 16,000-character limit.");
    const timeoutMs = Math.min(Math.max(options.timeoutMs ?? this.limits.commandTimeoutMs, 1_000), 600_000);
    const argv = buildHabitatArgv(record, command, {
      nodeRuntime: this.nodeRuntime,
      uid: this.habitatUid,
      gid: this.habitatGid,
      networkEnabled: this.networkEnabled,
      timeoutMs,
      cpuSeconds: undefined,
      cgroupPath: record.cgroupPath,
      root: process.getuid?.() === 0,
    });
    const started = Date.now();
    return new Promise<HabitatCommandResult>((resolvePromise, reject) => {
      const child = spawn(argv[0], argv.slice(1), {
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      let truncated = false;
      let timedOut = false;
      const cap = this.limits.maxOutputBytes;
      const collect = (current: string, chunk: Buffer): string => {
        if (current.length >= cap) {
          truncated = true;
          return current;
        }
        const remaining = cap - current.length;
        if (chunk.length > remaining) truncated = true;
        return current + chunk.subarray(0, remaining).toString("utf8");
      };
      child.stdout?.on("data", (chunk: Buffer) => {
        stdout = collect(stdout, chunk);
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr = collect(stderr, chunk);
      });
      const timer = setTimeout(() => {
        timedOut = true;
        this.killPid(child.pid);
      }, timeoutMs);
      child.once("error", (error) => {
        clearTimeout(timer);
        reject(new Error(`Failed to start habitat command: ${error.message}`));
      });
      child.once("close", (code, signal) => {
        clearTimeout(timer);
        resolvePromise({
          command,
          exitCode: code ?? (timedOut ? 124 : 1),
          signal: signal ?? undefined,
          stdout: redact(stdout),
          stderr: redact(stderr),
          durationMs: Math.max(0, Date.now() - started),
          timedOut,
          truncated,
        });
      });
    });
  }

  startProcess(id: string, command: string, options: { logName?: string } = {}): HabitatProcess {
    const record = this.get(id);
    if (record.status !== "ready") throw new Error(`Habitat ${id} is ${record.status}; cannot start a process.`);
    const logDir = resolve(this.recordsDir, id, "logs");
    mkdirSync(logDir, { recursive: true });
    const logPath = resolve(logDir, options.logName ?? `process-${Date.now()}.log`);
    const argv = buildHabitatArgv(record, command, {
      nodeRuntime: this.nodeRuntime,
      uid: this.habitatUid,
      gid: this.habitatGid,
      networkEnabled: this.networkEnabled,
      timeoutMs: 600_000,
      cpuSeconds: null,
      cgroupPath: record.cgroupPath,
      root: process.getuid?.() === 0,
    });
    const logFd = openSync(logPath, "a");
    const child = spawn(argv[0], argv.slice(1), {
      detached: true,
      stdio: ["ignore", logFd, logFd],
    });
    closeSync(logFd);
    child.unref();
    if (!child.pid) throw new Error("Failed to start habitat process.");
    return { pid: child.pid, logPath, startedAt: new Date().toISOString() };
  }

  killPid(pid: number | undefined): void {
    if (!pid) return;
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      runSync(this.privileged(["kill", "-TERM", "--", `-${pid}`]), { timeout: 5_000 });
    }
    setTimeout(() => {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        runSync(this.privileged(["kill", "-KILL", "--", `-${pid}`]), { timeout: 5_000 });
      }
    }, 2_000).unref();
  }

  stopProcess(pid: number | undefined): void {
    this.killPid(pid);
  }

  destroy(id: string, options: { purge?: boolean } = {}): void {
    const record = this.loadRecord(id);
    if (!record) return;
    if (this.netnsExists(record.netns)) {
      this.runPrivileged(["ip", "netns", "del", record.netns]);
    }
    if (runSync(["ip", "link", "show", record.hostInterface], { timeout: 5_000 }).ok) {
      this.runPrivileged(["ip", "link", "del", record.hostInterface]);
    }
    if (record.cgroupPath) {
      runSync(this.privileged(["sh", "-c", `printf '1' > ${JSON.stringify(record.cgroupPath + "/cgroup.kill")} 2>/dev/null || true`]), { timeout: 5_000 });
      runSync(this.privileged(["rmdir", record.cgroupPath]), { timeout: 5_000 });
    }
    record.status = "stopped";
    this.saveRecord(record);
    if (options.purge) {
      const workspace = record.workspace;
      if (!workspace.startsWith(resolve(this.recordsDir, id))) throw new Error("Refusing to purge a workspace outside the habitat root.");
      runSync(this.privileged(["rm", "-rf", resolve(this.recordsDir, id)]), { timeout: 30_000 });
    }
  }

  cleanupFailed(id: string): void {
    const record = this.loadRecord(id);
    if (!record) return;
    if (this.netnsExists(record.netns)) this.runPrivileged(["ip", "netns", "del", record.netns]);
    if (runSync(["ip", "link", "show", record.hostInterface], { timeout: 5_000 }).ok) {
      this.runPrivileged(["ip", "link", "del", record.hostInterface]);
    }
  }

  static isIPv4(value: string): boolean {
    return isIP(value) === 4;
  }
}
