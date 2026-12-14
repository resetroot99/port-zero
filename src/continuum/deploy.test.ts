import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";

const ROOT = process.cwd();
const DEPLOY = resolve(ROOT, "deploy");

function text(file: string): string {
  return readFileSync(resolve(DEPLOY, file), "utf8");
}

describe("deployment package", () => {
  it("defines a host-network Compose stack with internal services and an optional runtime", () => {
    const compose = parseYaml(text("compose.yaml")) as {
      name: string;
      services: Record<string, { network_mode?: string; privileged?: boolean; profiles?: string[]; volumes?: string[] }>;
    };
    expect(compose.name).toBe("portzero");
    expect(Object.keys(compose.services).sort()).toEqual(["caddy", "forgejo", "runtime", "verdaccio"]);
    expect(compose.services.forgejo?.network_mode).toBe("host");
    expect(compose.services.verdaccio?.network_mode).toBe("host");
    expect(compose.services.caddy?.profiles).toEqual(["infra"]);
    expect(compose.services.runtime?.profiles).toEqual(["runtime"]);
    expect(compose.services.runtime?.privileged).toBe(true);
    expect(compose.services.runtime?.network_mode).toBe("host");
    expect(compose.services.forgejo?.volumes?.join(" ")).toContain("/var/lib/portzero/services/forgejo");
    expect(compose.services.verdaccio?.volumes?.join(" ")).toContain("/var/lib/portzero/services/verdaccio");
  });

  it("keeps the systemd unit privileged, restarting, and pinned to the host Node runtime", () => {
    const unit = text("portzero-continuum.service");
    expect(unit).toContain("[Unit]");
    expect(unit).toContain("[Service]");
    expect(unit).toContain("[Install]");
    expect(unit).toContain("User=root");
    expect(unit).toContain("EnvironmentFile=/etc/portzero/continuum.env");
    expect(unit).toContain("Environment=PATH=/opt/portzero-runtime/node/bin:");
    expect(unit).toContain("ExecStart=/usr/bin/env pnpm continuum serve");
    expect(unit).toContain("Restart=always");
    expect(unit).toContain("RestartSec=20");
    expect(unit).toContain("NoNewPrivileges=false");
    expect(unit).toContain("ReadWritePaths=/var/lib/portzero /sys/fs/cgroup");
    expect(unit).toContain("WantedBy=multi-user.target");
  });

  it("serves the static site and proxies both public observation paths", () => {
    const caddy = text("Caddyfile");
    expect(caddy).toContain("root * /srv/portzero/dist");
    expect(caddy).toContain("handle_path /continuum-api/*");
    expect(caddy).toContain("reverse_proxy 127.0.0.1:8787");
    expect(caddy).toContain("handle /api/*");
    expect(caddy).toContain("Strict-Transport-Security");
    expect(caddy).toContain("try_files {path} {path}/ /404.html");
  });

  it("parses the internal service configuration and documents discovery names", () => {
    const verdaccio = parseYaml(text("verdaccio/config.yaml")) as {
      storage: string;
      packages: Record<string, { access: string; publish: string }>;
    };
    expect(verdaccio.storage).toBe("/verdaccio/storage");
    expect(verdaccio.packages["@portzero/*"]?.access).toBe("$authenticated");
    expect(verdaccio.packages["@portzero/*"]?.publish).toBe("$authenticated");

    const forgejo = text("forgejo/app.ini");
    expect(forgejo).toContain("DOMAIN = git.pz.internal");
    expect(forgejo).toContain("HTTP_PORT = 3001");
    expect(forgejo).toContain("DISABLE_REGISTRATION = true");
    expect(forgejo).toContain("DB_TYPE = sqlite3");

    const dns = text("dnsmasq/portzero.conf");
    expect(dns).toContain("listen-address=10.200.0.1");
    expect(dns).toContain("address=/pz.internal/10.200.0.1");
    expect(dns).toContain("no-resolv");
  });

  it("keeps model keys as environment references and declares hard budgets", () => {
    const env = text("continuum.env.example");
    expect(env).toContain("PORTZERO_ADMIN_TOKEN=replace-with-a-32-byte-random-token");
    expect(env).toContain("PORTZERO_GLOBAL_TOKEN_LIMIT=5000000");
    expect(env).toContain("PORTZERO_GLOBAL_USD_LIMIT=100");
    expect(env).toContain("PORTZERO_INHABITANT_TOKEN_LIMIT=1000000");
    expect(env).toContain("PORTZERO_INHABITANT_USD_LIMIT=25");
    const line = env.split("\n").find((entry) => entry.startsWith("PORTZERO_MODELS_JSON="));
    expect(line).toBeTruthy();
    const models = JSON.parse(line!.slice("PORTZERO_MODELS_JSON=".length)) as Array<Record<string, unknown>>;
    expect(models).toHaveLength(2);
    expect(models.every((model) => typeof model.apiKeyEnv === "string")).toBe(true);
    expect(JSON.stringify(models)).not.toMatch(/sk-[a-zA-Z0-9]/);
  });

  it("plans a 168-hour experiment without claiming it ran", () => {
    const plan = JSON.parse(text("experiment-168h.plan.json")) as {
      status: string;
      durationHours: number;
      inhabitants: number;
      checkpoints: Array<{ atHour: number }>;
      stopConditions: string[];
    };
    expect(plan.status).toBe("planned-not-started");
    expect(plan.durationHours).toBe(168);
    expect(plan.inhabitants).toBe(3);
    expect(plan.checkpoints.map((checkpoint) => checkpoint.atHour)).toEqual(
      Array.from({ length: 28 }, (_, index) => (index + 1) * 6),
    );
    expect(plan.stopConditions.length).toBeGreaterThanOrEqual(5);
  });

  it("backs up and restores the continuum store, habitat workspace, and service data", () => {
    const temp = mkdtempSync(join(tmpdir(), "portzero-deploy-"));
    const state = join(temp, "state");
    const backups = join(temp, "backups");
    try {
      mkdirSync(join(state, "continuum"), { recursive: true });
      mkdirSync(join(state, "frontier/habitats/i-001/workspace"), { recursive: true });
      mkdirSync(join(state, "services/forgejo/data"), { recursive: true });
      writeFileSync(join(state, "continuum/state.json"), '{"eventCount":33}\n');
      writeFileSync(join(state, "frontier/habitats/i-001/workspace/tool.py"), "print('hello')\n");
      writeFileSync(join(state, "services/forgejo/data/marker"), "internal-git\n");

      const env = { ...process.env, PORTZERO_STATE_ROOT: state };
      execFileSync("bash", [resolve(DEPLOY, "backup.sh"), backups], { cwd: ROOT, env });
      const archive = readdirSync(backups).find((file) => file.endsWith(".tar.gz"));
      expect(archive).toMatch(/^portzero-\d{8}T\d{6}Z\.tar\.gz$/);
      expect(existsSync(join(backups, `${archive}.sha256`))).toBe(true);

      rmSync(state, { recursive: true, force: true });
      execFileSync("bash", [resolve(DEPLOY, "restore.sh"), join(backups, archive!)], { cwd: ROOT, env });

      expect(readFileSync(join(state, "continuum/state.json"), "utf8")).toBe('{"eventCount":33}\n');
      expect(readFileSync(join(state, "frontier/habitats/i-001/workspace/tool.py"), "utf8")).toBe(
        "print('hello')\n",
      );
      expect(readFileSync(join(state, "services/forgejo/data/marker"), "utf8")).toBe("internal-git\n");
      const safety = readdirSync(temp).filter((name) => name.startsWith("state.before-restore-"));
      expect(safety).toHaveLength(0);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it("refuses an archive with a path-traversal entry", () => {
    const temp = mkdtempSync(join(tmpdir(), "portzero-restore-"));
    const state = join(temp, "state");
    const malicious = join(temp, "payload");
    const archive = join(temp, "unsafe.tar.gz");
    try {
      mkdirSync(state, { recursive: true });
      mkdirSync(malicious, { recursive: true });
      writeFileSync(join(malicious, "escape.txt"), "do not write outside\n");
      execFileSync("tar", ["--create", "--gzip", "--file", archive, "--directory", malicious, "."]);
      // Rewrite the entry name to ../escape.txt without changing the payload.
      execFileSync("tar", ["--create", "--gzip", "--file", archive, "--directory", malicious, "--transform", "s|^\\./|../|", "."]);
      expect(() =>
        execFileSync("bash", [resolve(DEPLOY, "restore.sh"), archive], {
          cwd: ROOT,
          env: { ...process.env, PORTZERO_STATE_ROOT: state },
          stdio: "pipe",
        }),
      ).toThrow();
      expect(existsSync(join(temp, "escape.txt"))).toBe(false);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
