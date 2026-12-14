import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Artifact, ArtifactExecutor, ArtifactResult, NousAgent } from "./types";

const DEFAULT_TIMEOUT_MS = 3_000;
const DEFAULT_OUTPUT_CAP = 16_384;

interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  durationMs: number;
}

function runProcess(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  outputCap: number,
): Promise<ProcessResult> {
  return new Promise((resolvePromise) => {
    const started = Date.now();
    const child = spawn(command, args, {
      cwd,
      env: {
        PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
        HOME: cwd,
        NODE_NO_WARNINGS: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        code,
        stdout: stdout.slice(0, outputCap),
        stderr: stderr.slice(0, outputCap),
        timedOut,
        durationMs: Date.now() - started,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (child.pid && process.platform !== "win32") {
          process.kill(-child.pid, "SIGKILL");
        } else {
          child.kill("SIGKILL");
        }
      } catch {
        child.kill("SIGKILL");
      }
      finish(null);
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < outputCap) stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < outputCap) stderr += chunk.toString();
    });
    child.on("error", (error) => {
      stderr += error.message;
      finish(null);
    });
    child.on("close", (code) => finish(code));
  });
}

function parseArtifactOutput(stdout: string): { passed: boolean; cases: number; output: string } {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      const parsed = JSON.parse(lines[index]) as { passed?: unknown; results?: unknown };
      if (typeof parsed.passed === "boolean" && Array.isArray(parsed.results)) {
        return {
          passed: parsed.passed,
          cases: parsed.results.length,
          output: lines[index].slice(0, 4_000),
        };
      }
    } catch {
      // Continue scanning earlier lines; Node may print a warning first.
    }
  }
  return { passed: false, cases: 0, output: stdout.slice(0, 4_000) || "No JSON result was produced." };
}

/**
 * A real child-process executor with a network namespace where the host
 * supports Linux user namespaces. The per-inhabitant working directory is a
 * path boundary, not a claim of a hardened filesystem jail.
 */
export class WorkspaceExecutor implements ArtifactExecutor {
  readonly mode: "namespace" | "process";
  readonly networkNamespace: boolean;
  private readonly root: string;
  private readonly timeoutMs: number;
  private readonly outputCap: number;

  constructor(root: string, timeoutMs = DEFAULT_TIMEOUT_MS, outputCap = DEFAULT_OUTPUT_CAP) {
    this.root = resolve(root);
    this.timeoutMs = timeoutMs;
    this.outputCap = outputCap;
    this.networkNamespace = process.platform === "linux" && existsSync("/usr/bin/unshare");
    this.mode = this.networkNamespace ? "namespace" : "process";
    mkdirSync(this.root, { recursive: true });
  }

  private workspaceFor(agent: NousAgent): string {
    const safeId = agent.identity.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    const workspace = resolve(this.root, safeId);
    mkdirSync(workspace, { recursive: true });
    return workspace;
  }

  async validate(agent: NousAgent, artifact: Artifact): Promise<ArtifactResult> {
    const workspace = this.workspaceFor(agent);
    writeFileSync(resolve(workspace, "artifact.js"), artifact.code, "utf8");
    const args = this.networkNamespace
      ? ["--user", "--map-root-user", "--net", "--mount", "--pid", "--fork", process.execPath, "artifact.js"]
      : ["artifact.js"];
    const command = this.networkNamespace ? "/usr/bin/unshare" : process.execPath;
    const result = await runProcess(command, args, workspace, this.timeoutMs, this.outputCap);
    const parsed = parseArtifactOutput(result.stdout);
    const passed = result.code === 0 && !result.timedOut && parsed.passed;
    const diagnostic = result.timedOut
      ? `Execution exceeded ${this.timeoutMs} ms.`
      : result.stderr
        ? result.stderr.slice(0, 1_000)
        : parsed.output;

    return {
      passed,
      cases: parsed.cases,
      output: diagnostic,
      durationMs: result.durationMs,
      isolation: this.networkNamespace ? "linux-netns+pidns+per-agent-cwd" : "process+per-agent-cwd",
    };
  }
}
