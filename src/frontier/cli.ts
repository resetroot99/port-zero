import { resolve } from "node:path";
import { EgressGateway, egressPolicyFromEnv } from "./egress";
import { HabitatBrowser } from "./browser";
import { FrontierAgent } from "./agent";
import { FrontierScheduler } from "./scheduler";
import { HabitatManager } from "./habitat";
import { InternalGateway, ServiceManager, ServiceRegistry } from "./services";
import { ArtifactRegistry } from "./artifacts";
import { LeaseRegistry } from "./leases";

const args = process.argv.slice(2).filter((argument) => argument !== "--");

function stringArg(name: string, fallback = ""): string {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1] ?? fallback;
}

function numberArg(name: string, fallback: number): number {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const parsed = Number.parseInt(args[index + 1] ?? "", 10);
  if (!Number.isFinite(parsed)) throw new Error(`--${name} requires an integer.`);
  return parsed;
}

function flag(name: string): boolean {
  return args.includes(`--${name}`);
}

function listArg(name: string): string[] {
  return stringArg(name, "").split(",").map((entry) => entry.trim()).filter(Boolean);
}

function root(): string {
  return resolve(stringArg("root", ".portzero-frontier"));
}

function print(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

async function pilot(): Promise<void> {
  const manager = new HabitatManager({ root: root() });
  const prerequisites = manager.prerequisites();
  if (!prerequisites.ok) {
    print({ ok: false, prerequisites });
    throw new Error("Habitat prerequisites are not satisfied. Install bubblewrap, Chromium, and passwordless root access for namespaces.");
  }
  const habitatId = stringArg("habitat", "I-001");
  const inhabitantId = stringArg("inhabitant", habitatId);
  const managerRecord = manager.create(habitatId, inhabitantId);
  const egress = new EgressGateway({
    host: managerRecord.gatewayAddress,
    port: manager.egressPort,
    policy: egressPolicyFromEnv(),
    logPath: resolve(manager.root, "egress.jsonl"),
  });
  await egress.start();
  const registry = new ServiceRegistry(manager.root);
  const services = new ServiceManager({ manager, registry });
  const gateway = new InternalGateway({ registry, host: managerRecord.gatewayAddress, port: manager.servicesPort });
  await gateway.start();
  const browser = flag("no-browser") ? undefined : new HabitatBrowser({ manager, habitatId });
  const agent = new FrontierAgent({
    root: manager.root,
    manager,
    services,
    artifacts: new ArtifactRegistry({ manager }),
    leases: new LeaseRegistry(manager.root),
    browser,
    maxSteps: numberArg("steps", 8),
    maxModelCalls: numberArg("max-model-calls", 10),
    maxTokens: numberArg("max-tokens", 250_000),
    maxWallMs: numberArg("max-wall-minutes", 20) * 60_000,
  });
  const project = agent.createProject({
    inhabitantId,
    habitatId,
    objective: stringArg("objective", "") || undefined,
    id: stringArg("run-id", "") || undefined,
  });
  console.log(`Port Zero frontier pilot starting: habitat=${habitatId} project=${project.id}`);
  console.log(`  workspace: ${managerRecord.workspace}`);
  console.log(`  gateway:   http://${managerRecord.gatewayAddress}:${manager.egressPort}`);
  console.log(`  services:  http://${managerRecord.gatewayAddress}:${manager.servicesPort}`);
  try {
    const result = await agent.run(project);
    const summary = agent.writeEvidence(result);
    print({
      ...summary,
      objectiveStatus: result.objectiveStatus,
      summary: result.summary,
      services: result.services,
      boundaries: result.boundaries,
      limitations: result.limitations,
      prerequisites,
    });
    console.log(`Evidence: ${summary.evidencePath}`);
  } finally {
    await agent.close();
    services.stopAll();
    await gateway.stop();
    await egress.stop();
  }
}

async function probe(): Promise<void> {
  const manager = new HabitatManager({ root: root() });
  const prerequisites = manager.prerequisites();
  if (!prerequisites.ok) {
    print({ ok: false, prerequisites });
    throw new Error("Habitat prerequisites are not satisfied.");
  }
  const habitatId = stringArg("habitat", "I-001");
  const habitat = manager.create(habitatId, stringArg("inhabitant", habitatId));
  const port = numberArg("port", 18080);
  const startedAt = new Date().toISOString();
  const egressLogPath = resolve(manager.root, "egress.jsonl");
  const egress = new EgressGateway({
    host: habitat.gatewayAddress,
    port: manager.egressPort,
    policy: egressPolicyFromEnv(),
    logPath: egressLogPath,
  });
  await egress.start();
  const registry = new ServiceRegistry(manager.root);
  const stale = registry.findByPort(habitatId, port);
  if (stale) {
    manager.stopProcess(stale.pid);
    registry.remove(stale.id);
  }
  const services = new ServiceManager({ manager, registry });
  const gateway = new InternalGateway({ registry, host: habitat.gatewayAddress, port: manager.servicesPort });
  await gateway.start();
  const browser = new HabitatBrowser({ manager, habitatId });
  let service: Awaited<ReturnType<ServiceManager["publish"]>> | undefined;
  try {
    const snapshot = await browser.open(stringArg("url", "https://example.com"));
    const screenshot = await browser.screenshot("capability-probe");
    service = await services.publish({
      habitatId,
      name: stringArg("name", "capability-probe"),
      description: "Deterministic host acceptance probe, not an inhabitant objective.",
      port,
      healthPath: "/health",
      command:
        `node -e 'const http=require("http");const s=http.createServer((q,r)=>{if(q.url==="/health"){r.writeHead(200,{"content-type":"application/json"});r.end(JSON.stringify({ok:true,service:"capability-probe"}));}else{r.writeHead(200,{"content-type":"text/plain"});r.end("portzero-probe");}});s.listen(${port},"0.0.0.0");'`,
    });
    const discoveryResponse = await fetch(`http://${habitat.gatewayAddress}:${manager.servicesPort}/services`);
    const discovery = (await discoveryResponse.json()) as unknown;
    const routeResponse = await fetch(new URL("health", service.url));
    const routeBody = await routeResponse.text();
    const blockedResponse = await fetch(service.url, { method: "POST" });
    const { mkdirSync, readFileSync, existsSync, writeFileSync } = await import("node:fs");
    let egressEvents = 0;
    let egressAllowed = 0;
    if (existsSync(egressLogPath)) {
      for (const line of readFileSync(egressLogPath, "utf8").split("\n").filter(Boolean)) {
        try {
          const event = JSON.parse(line) as { at?: string; allowed?: boolean };
          if (event.at && event.at >= startedAt) {
            egressEvents += 1;
            if (event.allowed) egressAllowed += 1;
          }
        } catch {
          // Keep the probe evidence even if one log line is damaged.
        }
      }
    }
    const evidence = {
      format: "portzero.capability-probe/1",
      generatedAt: new Date().toISOString(),
      habitat: { id: habitatId, guestAddress: habitat.guestAddress, status: habitat.status },
      browser: {
        url: snapshot.url,
        title: snapshot.title,
        status: snapshot.status,
        textExcerpt: snapshot.text.slice(0, 500),
        screenshot,
      },
      service: {
        id: service.id,
        status: service.status,
        url: service.url,
        healthPath: service.healthPath,
        logPath: service.logPath,
      },
      gateway: {
        discoveryStatus: discoveryResponse.status,
        discovery,
        routeStatus: routeResponse.status,
        routeBody,
        postStatus: blockedResponse.status,
      },
      egress: { events: egressEvents, allowed: egressAllowed },
      limitations: [
        "This probe verifies operational capability, not inhabitant emergence or autonomous objective quality.",
        "Browser access is read-only at the request-method layer; external content remains untrusted.",
        "The service is an internal gateway route, not a public internet deployment.",
      ],
      prerequisites,
    };
    const dir = resolve(manager.root, "probes");
    mkdirSync(dir, { recursive: true });
    const path = resolve(dir, `capability-probe-${Date.now()}.json`);
    writeFileSync(path, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
    print({ ...evidence, evidencePath: path });
  } finally {
    await browser.close();
    if (service && service.status === "running") services.stop(service.id);
    services.stopAll();
    await gateway.stop();
    await egress.stop();
  }
}

async function main(): Promise<void> {
  const command = args[0] ?? "status";
  if (command === "prereq") {
    print(new HabitatManager({ root: root() }).prerequisites());
    return;
  }
  if (command === "habitat") {
    const action = args[1] ?? "list";
    const manager = new HabitatManager({ root: root() });
    if (action === "create") {
      const id = stringArg("id", "I-001");
      print(manager.create(id, stringArg("inhabitant", id)));
      return;
    }
    if (action === "list") {
      print(manager.list());
      return;
    }
    if (action === "status") {
      print(manager.status(stringArg("id", "I-001")));
      return;
    }
    if (action === "exec") {
      const result = await manager.exec(stringArg("id", "I-001"), stringArg("command", "id; pwd; node --version"));
      print(result);
      if (result.exitCode !== 0) process.exitCode = 1;
      return;
    }
    if (action === "destroy") {
      manager.destroy(stringArg("id", "I-001"), { purge: flag("purge") });
      console.log("Habitat stopped.");
      return;
    }
    throw new Error("habitat action must be create, list, status, exec, or destroy.");
  }
  if (command === "browser") {
    const manager = new HabitatManager({ root: root() });
    const habitatId = stringArg("id", "I-001");
    manager.create(habitatId, stringArg("inhabitant", habitatId));
    const browser = new HabitatBrowser({ manager, habitatId });
    try {
      const snapshot = await browser.open(stringArg("url", "https://example.com"));
      const screenshot = await browser.screenshot("cli");
      print({ ...snapshot, screenshot });
    } finally {
      await browser.close();
    }
    return;
  }
  if (command === "services") {
    const manager = new HabitatManager({ root: root() });
    const registry = new ServiceRegistry(manager.root);
    print(registry.publicList(stringArg("id", "") || undefined));
    return;
  }
  if (command === "lease") {
    const action = args[1] ?? "list";
    const leases = new LeaseRegistry(root());
    if (action === "list") {
      print(leases.list({ subject: stringArg("subject", "") || undefined }));
      return;
    }
    if (action === "issue") {
      print(
        leases.issue({
          subject: stringArg("subject", ""),
          capability: stringArg("capability", ""),
          actions: listArg("actions"),
          domains: listArg("domains"),
          expiresAt: stringArg("expires-at", ""),
          maxUses: numberArg("max-uses", 1),
          approvedBy: stringArg("approved-by", ""),
          approvalReference: stringArg("approval-reference", ""),
          readOnly: !flag("allow-write"),
          maxBytesPerCall: numberArg("max-bytes", 1_048_576),
          notes: stringArg("notes", "") || undefined,
        }),
      );
      return;
    }
    if (action === "revoke") {
      print(leases.revoke(stringArg("id", ""), stringArg("reason", "")));
      return;
    }
    throw new Error("lease action must be list, issue, or revoke.");
  }
  if (command === "artifact") {
    const action = args[1] ?? "list";
    const manager = new HabitatManager({ root: root() });
    const registry = new ArtifactRegistry({ manager });
    if (action === "list") {
      print(registry.list({ habitatId: stringArg("habitat", "") || undefined }));
      return;
    }
    if (action === "publish") {
      print(
        await registry.publish({
          habitatId: stringArg("habitat", "I-001"),
          inhabitantId: stringArg("inhabitant", "I-001"),
          name: stringArg("name", ""),
          sourcePath: stringArg("path", ""),
          description: stringArg("description", "") || undefined,
          language: stringArg("language", "") || undefined,
          testCommand: stringArg("test-command", "") || undefined,
          lineage: listArg("lineage"),
        }),
      );
      return;
    }
    if (action === "adopt") {
      print(
        registry.adopt(
          stringArg("id", ""),
          stringArg("habitat", "I-001"),
          stringArg("inhabitant", "I-001"),
        ),
      );
      return;
    }
    if (action === "verify") {
      print(registry.verify(stringArg("id", "")));
      return;
    }
    throw new Error("artifact action must be list, publish, adopt, or verify.");
  }
  if (command === "project") {
    const action = args[1] ?? "list";
    const manager = new HabitatManager({ root: root() });
    const agent = new FrontierAgent({
      root: manager.root,
      manager,
      artifacts: new ArtifactRegistry({ manager }),
      leases: new LeaseRegistry(manager.root),
    });
    if (action === "create") {
      print(
        agent.createProject({
          inhabitantId: stringArg("inhabitant", "I-001"),
          habitatId: stringArg("habitat", "I-001"),
          objective: stringArg("objective", "") || undefined,
          id: stringArg("id", "") || undefined,
        }),
      );
      return;
    }
    if (action === "resume") {
      print(agent.resumeProject(stringArg("id", "")));
      return;
    }
    if (action === "step") {
      const project = agent.loadProject(stringArg("id", ""));
      print(await agent.step(project));
      return;
    }
    if (action === "serve") {
      const projectId = stringArg("id", "");
      const initial = agent.loadProject(projectId);
      const habitatId = stringArg("habitat", initial.habitatId);
      const managerRecord = manager.create(habitatId, initial.inhabitantId);
      const egress = new EgressGateway({
        host: managerRecord.gatewayAddress,
        port: manager.egressPort,
        policy: egressPolicyFromEnv(),
        logPath: resolve(manager.root, "egress.jsonl"),
      });
      await egress.start();
      const registry = new ServiceRegistry(manager.root);
      const services = new ServiceManager({ manager, registry });
      const gateway = new InternalGateway({ registry, host: managerRecord.gatewayAddress, port: manager.servicesPort });
      await gateway.start();
      const browser = flag("no-browser") ? undefined : new HabitatBrowser({ manager, habitatId });
      const runtimeAgent = new FrontierAgent({
        root: manager.root,
        manager,
        services,
        artifacts: new ArtifactRegistry({ manager }),
        leases: new LeaseRegistry(manager.root),
        browser,
        maxSteps: numberArg("steps", 10_000),
        maxModelCalls: numberArg("max-model-calls", 10_000),
        maxTokens: numberArg("max-tokens", 2_000_000),
        maxWallMs: numberArg("max-wall-minutes", 7 * 24 * 60) * 60_000,
      });
      let project = runtimeAgent.loadProject(projectId);
      if (project.status === "paused" || project.status === "failed") project = runtimeAgent.resumeProject(projectId);
      let scheduler: FrontierScheduler | undefined;
      let finished = false;
      let resolveDone: (() => void) | undefined;
      const done = new Promise<void>((resolvePromise) => {
        resolveDone = resolvePromise;
      });
      const shutdown = async () => {
        if (finished) return;
        finished = true;
        scheduler?.stop();
        await runtimeAgent.close();
        services.stopAll();
        await gateway.stop();
        await egress.stop();
        resolveDone?.();
      };
      scheduler = new FrontierScheduler({
        agent: runtimeAgent,
        projectId,
        intervalMs: numberArg("interval", 30_000),
        onStep: (current, summary) => {
          console.log(`step ${current.steps.length}: ${current.status} ${summary?.digest ?? ""}`);
          if (current.status !== "active") void shutdown();
        },
        onError: (error) => console.error(error.message),
      });
      process.once("SIGINT", () => void shutdown());
      process.once("SIGTERM", () => void shutdown());
      console.log(`Serving project ${projectId} in habitat ${habitatId} every ${scheduler.intervalMs} ms. Press Ctrl-C to stop.`);
      scheduler.start();
      await done;
      return;
    }
    if (action === "list") {
      const { readdirSync, existsSync } = await import("node:fs");
      const dir = resolve(manager.root, "projects");
      print(existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".json")) : []);
      return;
    }
    throw new Error("project action must be create, list, step, or serve.");
  }
  if (command === "pilot") {
    await pilot();
    return;
  }
  if (command === "probe") {
    await probe();
    return;
  }
  console.log(`Usage: pnpm frontier <prereq|habitat|browser|services|lease|artifact|project|pilot|probe> [options]`);
  console.log(`  habitat create|list|status|exec|destroy --id I-001 [--inhabitant I-001] [--command "..."]`);
  console.log(`  browser --id I-001 --url https://example.com`);
  console.log(`  lease list [--subject I-001]`);
  console.log(`  lease issue --subject I-001 --capability research.public --actions GET,HEAD --domains example.com --expires-at 2026-12-21T00:00:00Z --max-uses 10 --approved-by OPERATOR --approval-reference TICKET`);
  console.log(`  lease revoke --id lease-... --reason "operator revocation"`);
  console.log(`  artifact list [--habitat I-001]`);
  console.log(`  artifact publish --habitat I-001 --inhabitant I-001 --name dirhash --path dirhash.py --test-command "python3 -m py_compile dirhash.py"`);
  console.log(`  artifact adopt --id art-... --habitat I-002 --inhabitant I-002`);
  console.log(`  artifact verify --id art-...`);
  console.log(`  project create --id P-001 --habitat I-001 --inhabitant I-001 [--objective "..."]`);
  console.log(`  project resume|step|serve --id P-001 [--interval 30000] [--max-tokens 2000000]`);
  console.log(`  pilot --habitat I-001 --inhabitant I-001 --steps 8 [--max-tokens 250000] [--no-browser]`);
  console.log(`  probe --habitat I-001 --port 18080 [--url https://example.com]`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
