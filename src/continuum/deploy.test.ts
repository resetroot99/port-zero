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
    expect(caddy).toContain("basicauth {");
    expect(caddy).toContain("reverse_proxy 127.0.0.1:8787");
    expect(caddy).toContain("handle /api/*");
    expect(caddy).toContain("Strict-Transport-Security");
    expect(caddy).toContain("try_files {path} {path}/ /404.html");
    expect(caddy.indexOf("handle_path /continuum-api/*")).toBeLessThan(caddy.indexOf("handle /api/*"));
    expect(caddy.indexOf("handle /api/*")).toBeLessThan(caddy.indexOf("handle {"));
  });

  it("keeps the SRP bridge private and puts basic auth in front of the operator console", () => {
    const caddy = text("Caddyfile");
    expect(caddy).toContain("handle /api/srp/*");
    expect(caddy).toContain("handle /srp/*");
    expect(caddy.match(/respond "Not found\." 404/g)).toHaveLength(2);
    expect(caddy).toContain("@operator path /operator /operator/*");
    expect(caddy).toContain("basicauth {");
    expect(caddy).toContain("operator {$PORTZERO_OPERATOR_HASH}");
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

  it("keeps model keys as environment references and declares Genesis VI hard budgets", () => {
    const env = text("continuum.env.example");
    expect(env).toContain("PORTZERO_ADMIN_TOKEN=replace-with-a-32-byte-random-token");
    expect(env).toContain("PORTZERO_OPERATOR_READ_TOKEN=replace-with-a-separate-32-byte-random-token");
    expect(env).toContain("PORTZERO_SRP_TOKEN=replace-with-a-32-byte-random-token");
    expect(env).toContain("PORTZERO_GLOBAL_TOKEN_LIMIT=2000000");
    expect(env).toContain("PORTZERO_GLOBAL_USD_LIMIT=3");
    expect(env).toContain("PORTZERO_INHABITANT_TOKEN_LIMIT=1000000");
    expect(env).toContain("PORTZERO_INHABITANT_USD_LIMIT=1.5");
    expect(env).toContain("PORTZERO_PERIOD_DAYS=7");
    expect(env).toContain("PORTZERO_EXPERIMENT_HOURS=168");
    expect(env).toContain("PORTZERO_EXPERIMENT_USD_LIMIT=3");
    expect(env).toContain("PORTZERO_REQUIRE_EXPERIMENT=1");
    const line = env.split("\n").find((entry) => entry.startsWith("PORTZERO_MODELS_JSON="));
    expect(line).toBeTruthy();
    const models = JSON.parse(line!.slice("PORTZERO_MODELS_JSON=".length)) as Array<Record<string, unknown>>;
    expect(models).toHaveLength(2);
    expect(models.every((model) => typeof model.apiKeyEnv === "string")).toBe(true);
    expect(JSON.stringify(models)).not.toMatch(/sk-[a-zA-Z0-9]/);
  });

  it("ships a hardened loopback bridge and scheduled backup and health units", () => {
    const bridge = text("genesis-vi/portzero-bridge.service");
    expect(bridge).toContain("After=network-online.target portzero-continuum.service");
    expect(bridge).toContain("User=portzero-bridge");
    expect(bridge).toContain("EnvironmentFile=/etc/portzero/bridge.env");
    expect(bridge).toContain("Environment=XDG_CONFIG_HOME=/var/lib/portzero/bridge/.config");
    expect(bridge).toContain("Environment=XDG_CACHE_HOME=/var/lib/portzero/bridge/.cache");
    expect(bridge).toContain("pnpm bridge serve");
    expect(bridge).toContain("NoNewPrivileges=true");
    expect(bridge).toContain("ProtectSystem=strict");
    expect(bridge).toContain("ReadWritePaths=/var/lib/portzero/bridge");

    const bridgeEnv = text("genesis-vi/bridge.env.example");
    expect(bridgeEnv).toContain("PORTZERO_BRIDGE_HOST=127.0.0.1");
    expect(bridgeEnv).toContain("PORTZERO_BRIDGE_PORT=8788");
    expect(bridgeEnv).toContain("PORTZERO_SRP_TOKEN=replace-with-the-continuum-srp-token");
    expect(bridgeEnv).toContain("PORTZERO_SRP_BRIDGE_SECRET=replace-with-a-48-byte-random-secret");
    expect(bridgeEnv).not.toMatch(/PORTZERO_ADMIN_TOKEN=/);

    const backup = text("genesis-vi/portzero-backup.service");
    expect(backup).toContain("EnvironmentFile=-/etc/portzero/backup.env");
    expect(backup).toContain("EnvironmentFile=-/etc/portzero/genesis-vi.env");
    expect(backup).toContain("RESTIC_CACHE_DIR=/var/lib/portzero/restic-cache");
    expect(backup).toContain("ProtectHome=read-only");
    const backupTimer = text("genesis-vi/portzero-backup.timer");
    expect(backupTimer).toContain("OnCalendar=*-*-* 03:30:00 UTC");
    expect(backupTimer).toContain("Persistent=true");
    const healthTimer = text("genesis-vi/portzero-healthcheck.timer");
    expect(healthTimer).toContain("OnUnitActiveSec=5min");

    const hostEnv = text("genesis-vi/genesis-vi.env.example");
    expect(hostEnv).toContain("PORTZERO_OPERATOR_HASH=replace-with-a-caddy-bcrypt-hash");
    expect(hostEnv).toContain("PORTZERO_INFINITY_BASE_URL=https://infinity.example.org");
    expect(hostEnv).toContain("PORTZERO_OFFSITE_SCRIPT=");
  });

  it("keeps the one-command installer pinned and refuses to guess an INFINITY backend", () => {
    const install = text("genesis-vi/install.sh");
    expect(install).toContain('NODE_VERSION="${PORTZERO_NODE_VERSION:-22.23.4}"');
    expect(install).toContain('PNPM_VERSION="${PORTZERO_PNPM_VERSION:-11.25.0}"');
    expect(install).toContain("SHASUMS256");
    expect(install).toContain("--continuum-only");
    expect(install).toContain("PORTZERO_INFINITY_BASE_URL");
    expect(install).toContain("portzero-bridge.service");
    expect(install).toContain('install -d -m 711 -o root -g root "${STATE_ROOT}"');
    expect(install).toContain('"${BRIDGE_ROOT}/.config/pnpm"');
    expect(text("genesis-vi/preflight.sh")).toContain('"${node_bin}" "${pnpm_bin}" --version');
    expect(install).toContain("portzero-healthcheck.timer");
    expect(install).toContain("install -d -m 750 /var/log/caddy");
    expect(install).toContain("preflight.sh");

    const preflight = text("genesis-vi/preflight.sh");
    expect(preflight).toContain("portzero.preflight/1");
    expect(preflight).toContain("--allow-non-ubuntu");
    expect(preflight).toContain("--no-fail");
    expect(preflight).toContain("backup-drill");
    expect(preflight).toContain("restore-drill");
    expect(preflight).toContain("infinity");
    expect(preflight).toContain("srp-token");
    expect(preflight).toContain("optional model/provider placeholders");
    expect(install).toContain('export PORTZERO_INFINITY_BASE_URL="${INFINITY_URL}"');

    const healthcheck = text("genesis-vi/healthcheck.sh");
    expect(healthcheck).toContain("/var/lib/portzero/health/latest.json");
    expect(healthcheck).toContain("portzero-bridge");
    expect(healthcheck).toContain("disk");

    const guide = text("genesis-vi/README.md");
    expect(guide).toContain("$32.99/month");
    expect(guide).toContain("$6.95/TB/month");
    expect(guide).toContain("first-contact");
    expect(guide).toContain("No 20i VPS");
  });

  it("keeps the local public edge narrow, loopback-only, and tunnel-ready", () => {
    const edge = text("local/Caddyfile.public-edge");
    expect(edge).toContain("auto_https off");
    expect(edge).toContain("admin off");
    expect(edge).toContain("bind 127.0.0.1");
    expect(edge).toContain("127.0.0.1:{$PORTZERO_PUBLIC_EDGE_PORT:8790}");
    expect(edge).toContain("handle /api/public/*");
    expect(edge).toContain("reverse_proxy 127.0.0.1:8787");
    expect(edge).not.toContain("reverse_proxy 127.0.0.1:8788");
    expect(edge).toContain('respond "Not found." 404');

    const tunnel = text("local/cloudflared.yml.example");
    expect(tunnel).toContain("service: http://127.0.0.1:8790");
    const tunnelDirectives = tunnel.split("\n").filter((line) => !line.trim().startsWith("#")).join("\n");
    expect(tunnelDirectives).not.toContain("8787");
    expect(tunnelDirectives).not.toContain("8788");
    expect(tunnel).toContain("http_status:404");

    const localGuide = text("local/README.md");
    expect(localGuide).toContain("Configuration A");
    expect(localGuide).toContain("not a 24/7 cloud service");
    expect(localGuide).toContain("caffeinate");
    expect(localGuide).toContain("migration export");
    expect(localGuide).toContain("Tailscale Funnel");
    expect(localGuide).toContain("Cloudflare Tunnel");
  });

  it("builds and verifies a credential-free static package for 20i reseller hosting", () => {
    const build = text("20i/build-static.sh");
    expect(build).toContain("PUBLIC_CONTINUUM_API_URL");
    expect(build).toContain("PUBLIC_SITE_URL");
    expect(build).toContain("pnpm build");
    expect(build).toContain("deployment.json");
    expect(build).toContain("grep -R -I -E");
    expect(build).toContain("portzero-20i-static.tar.gz");

    const verify = text("20i/verify-static.sh");
    expect(verify).toContain("sha256 mismatch");
    expect(verify).toContain("size mismatch");
    expect(verify).toContain("unsafe manifest path");
    expect(verify).toContain("duplicate manifest path");

    const htaccess = text("20i/.htaccess");
    expect(htaccess).toContain("Options -Indexes");
    expect(htaccess).toContain("RewriteCond %{HTTPS} !=on");
    expect(htaccess).toContain("X-Content-Type-Options");
    expect(htaccess).toContain("llms");

    const guide = text("20i/README.md");
    expect(guide).toContain("Node.JS isn't currently supported");
    expect(guide).toContain("public_html");
    expect(guide).toContain("$0/month");
    expect(guide).toContain("not** suitable for the Continuum runtime");

    const evaluation = readFileSync(resolve(ROOT, "docs/20i-deployment-evaluation.md"), "utf8");
    expect(evaluation).toContain("$32.99/month");
    expect(evaluation).toContain("2 GB");
    expect(evaluation).toContain("4 GB");
    expect(evaluation).toContain("8 GB");
    expect(evaluation).toContain("No 20i VPS");
  });

  it("documents the local installer profile and the migration command", () => {
    const install = text("genesis-vi/install.sh");
    expect(install).toContain("--local");
    expect(install).toContain("Caddyfile.public-edge");
    expect(install).toContain("PORTZERO_DEPLOYMENT_PROFILE");
    expect(install).toContain("check-tunnel.sh");
    const preflight = text("genesis-vi/preflight.sh");
    expect(preflight).toContain("--local");
    expect(preflight).toContain("check_local_profile");
    expect(preflight).toContain("Local public edge is loopback-only");
    const cli = readFileSync(resolve(ROOT, "src/continuum/cli.ts"), "utf8");
    expect(cli).toContain("migration export");
    expect(cli).toContain("migration import");
  });

  it("plans a 168-hour experiment without claiming it ran", () => {
    const plan = JSON.parse(text("experiment-168h.plan.json")) as {
      status: string;
      durationHours: number;
      inhabitants: number;
      inferenceUsdHardLimit: number;
      checkpoints: Array<{ atHour: number }>;
      stopConditions: string[];
    };
    expect(plan.status).toBe("planned-not-started");
    expect(plan.durationHours).toBe(168);
    expect(plan.inhabitants).toBe(2);
    expect(plan.inferenceUsdHardLimit).toBe(3);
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

  it("invokes an executable off-site hook with the archive and checksum", () => {
    const temp = mkdtempSync(join(tmpdir(), "portzero-offsite-"));
    const state = join(temp, "state");
    const backups = join(temp, "backups");
    const hookOutput = join(temp, "hook.log");
    const hook = join(temp, "offsite.sh");
    try {
      mkdirSync(join(state, "continuum"), { recursive: true });
      writeFileSync(join(state, "continuum/state.json"), "{}\n");
      writeFileSync(hook, `#!/usr/bin/env bash\nprintf '%s\\n%s\\n' "$1" "$2" > "${hookOutput}"\n`);
      execFileSync("chmod", ["+x", hook]);
      execFileSync("bash", [resolve(DEPLOY, "backup.sh"), backups], {
        cwd: ROOT,
        env: { ...process.env, PORTZERO_STATE_ROOT: state, PORTZERO_OFFSITE_SCRIPT: hook },
      });
      const [archive, checksum] = readFileSync(hookOutput, "utf8").trim().split("\n");
      expect(archive).toMatch(/^.*portzero-\d{8}T\d{6}Z\.tar\.gz$/);
      expect(checksum).toBe(`${archive}.sha256`);
      expect(existsSync(checksum)).toBe(true);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it("rejects a non-executable off-site hook instead of silently skipping replication", () => {
    const temp = mkdtempSync(join(tmpdir(), "portzero-offsite-bad-"));
    const state = join(temp, "state");
    const backups = join(temp, "backups");
    const hook = join(temp, "offsite.sh");
    try {
      mkdirSync(join(state, "continuum"), { recursive: true });
      writeFileSync(join(state, "continuum/state.json"), "{}\n");
      writeFileSync(hook, "#!/usr/bin/env bash\nexit 0\n");
      expect(() =>
        execFileSync("bash", [resolve(DEPLOY, "backup.sh"), backups], {
          cwd: ROOT,
          env: { ...process.env, PORTZERO_STATE_ROOT: state, PORTZERO_OFFSITE_SCRIPT: hook },
          stdio: "pipe",
        }),
      ).toThrow();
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
