import { existsSync, readFileSync, readdirSync, statfsSync, writeFileSync } from "node:fs";
import { freemem, hostname, loadavg, totalmem, uptime } from "node:os";
import { resolve } from "node:path";
import { ArtifactRegistry } from "../frontier/artifacts";
import { HabitatBrowser } from "../frontier/browser";
import { EgressGateway, egressPolicyFromEnv } from "../frontier/egress";
import { FrontierAgent } from "../frontier/agent";
import { HabitatManager } from "../frontier/habitat";
import { LeaseRegistry } from "../frontier/leases";
import { InternalGateway, ServiceManager, ServiceRegistry } from "../frontier/services";
import { ContinuumControlPlane } from "./control-plane";
import { runConformance } from "./conformance";
import { InternalDns } from "./dns";
import { answerInfinityMail } from "./infinity-mail";
import { answerSrpMail } from "./srp-mail";
import { ModelGateway } from "./model-gateway";
import { buildModelProviders } from "./provider-config";
import { defaultHistoricalContinuityPacket, exportInhabitantCapsule, verifyInhabitantCapsule } from "./capsule";
import { assessMeaningfulActivity } from "./activity";
import { KnowledgeStore } from "../frontier/knowledge";
import {
  defaultMigrationOutput,
  exportMigrationBundle,
  importMigrationBundle,
  verifyMigrationBundle,
} from "./migration";
import { ContinuumStore } from "./store";
import { ContinuumSupervisor, publicProjectsFromDisk } from "./supervisor";
import { ContinuumTools } from "./tools";
import type { PublicProject } from "./types";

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

function continuumRoot(): string {
  return resolve(stringArg("root", ".portzero-continuum"));
}

function frontierRoot(): string {
  return resolve(stringArg("frontier-root", ".portzero-frontier"));
}

function print(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

function publicProjects(root: string): PublicProject[] {
  const directory = resolve(root, "projects");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((file) => file.endsWith(".json"))
    .flatMap((file) => {
      try {
        const project = JSON.parse(readFileSync(resolve(directory, file), "utf8")) as {
          id: string;
          inhabitantId: string;
          habitatId: string;
          status: PublicProject["status"];
          pauseReason?: string;
          objective?: string;
          objectiveStatus?: PublicProject["objectiveStatus"];
          steps?: unknown[];
          modelCalls?: number;
          inputTokens?: number;
          outputTokens?: number;
          services?: unknown[];
          artifacts?: unknown[];
          updatedAt: string;
        };
        return [{
          id: project.id,
          inhabitantId: project.inhabitantId,
          habitatId: project.habitatId,
          status: project.status,
          pauseReason: project.pauseReason,
          objective: project.objective,
          objectiveStatus: project.objectiveStatus,
          steps: project.steps?.length ?? 0,
          modelCalls: project.modelCalls ?? 0,
          inputTokens: project.inputTokens ?? 0,
          outputTokens: project.outputTokens ?? 0,
          services: project.services?.length ?? 0,
          artifacts: project.artifacts?.length ?? 0,
          updatedAt: project.updatedAt,
        }];
      } catch {
        return [];
      }
    })
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function storeFromOptions(): ContinuumStore {
  return new ContinuumStore({
    root: continuumRoot(),
    globalTokenLimit: numberArg("global-token-limit", Number(process.env.PORTZERO_GLOBAL_TOKEN_LIMIT ?? "5000000")),
    globalUsdLimit: Number(stringArg("global-usd-limit", process.env.PORTZERO_GLOBAL_USD_LIMIT ?? "100")),
    inhabitantTokenLimit: numberArg("inhabitant-token-limit", Number(process.env.PORTZERO_INHABITANT_TOKEN_LIMIT ?? "1000000")),
    inhabitantUsdLimit: Number(stringArg("inhabitant-usd-limit", process.env.PORTZERO_INHABITANT_USD_LIMIT ?? "25")),
    periodDays: numberArg("period-days", Number(process.env.PORTZERO_PERIOD_DAYS ?? "30")),
    requireExperiment: flag("require-experiment") || process.env.PORTZERO_REQUIRE_EXPERIMENT === "1",
    experimentHours: numberArg("experiment-hours", Number(process.env.PORTZERO_EXPERIMENT_HOURS ?? "168")),
    experimentUsdLimit: Number(stringArg("experiment-usd-limit", process.env.PORTZERO_EXPERIMENT_USD_LIMIT ?? "3")),
  });
}

function publicArtifact(artifact: ReturnType<ArtifactRegistry["get"]>): Record<string, unknown> {
  return {
    id: artifact.id,
    name: artifact.name,
    description: artifact.description,
    habitatId: artifact.habitatId,
    inhabitantId: artifact.inhabitantId,
    createdAt: artifact.createdAt,
    updatedAt: artifact.updatedAt,
    language: artifact.language,
    sourceHash: artifact.sourceHash,
    bytes: artifact.bytes,
    dependencies: artifact.dependencies,
    permissions: artifact.permissions,
    tests: artifact.tests,
    status: artifact.status,
    lineage: artifact.lineage,
    adoptions: artifact.adoptions.map(({ installedPath: _installedPath, ...rest }) => rest),
    resourceRequirements: artifact.resourceRequirements,
  };
}

function experimentPlan(hours: number, inhabitants: number): Record<string, unknown> {
  return {
    format: "portzero.experiment-plan/1",
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    status: "planned-not-started",
    durationHours: hours,
    inhabitants,
    hardUsdLimit: Number(process.env.PORTZERO_EXPERIMENT_USD_LIMIT ?? "3"),
    note:
      "This is a preparation artifact. It is not evidence that the 168-hour experiment ran. Start it only after the external runtime, backups, model budget, and operator monitoring are in place.",
    requiredInfrastructure: [
      "Ubuntu 24.04 host with cgroup v2, root, bubblewrap, iproute2, iptables, socat, Chromium, and a host-independent Node runtime",
      "systemd service portzero-continuum.service",
      "Caddy TLS reverse proxy and a public domain",
      "Forgejo internal Git and Verdaccio internal package registry",
      "internal DNS and the host-owned service gateway",
      "Postgres or durable JSON backups for the continuum store and every habitat workspace",
      "at least one approved OpenAI-compatible model provider with an independently enforced budget",
    ],
    checkpoints: Array.from({ length: Math.ceil(hours / 6) }, (_, index) => ({
      atHour: Math.min(hours, (index + 1) * 6),
      checks: ["process uptime", "event-chain verification", "backup restore drill", "budget ledger", "service health", "inhabitant progress"],
    })),
    stopConditions: [
      "event-chain verification fails",
      "model spending exceeds the global or per-inhabitant budget",
      "a habitat escapes its network or filesystem boundary",
      "the operator revokes consent or a capability lease",
      "the host cannot maintain backups or supervision",
    ],
    metrics: ["uptime", "events", "projects", "services", "messages", "capability requests", "validated artifacts", "model tokens and USD", "recoveries", "security incidents"],
  };
}

function resourceStatus(root: string): Record<string, unknown> {
  const memory = process.memoryUsage();
  let disk: Record<string, unknown> = { available: false };
  try {
    const stats = statfsSync(root);
    const blockSize = Number(stats.bsize);
    disk = {
      available: true,
      blockSize,
      totalBytes: Number(stats.blocks) * blockSize,
      freeBytes: Number(stats.bfree) * blockSize,
      usedBytes: (Number(stats.blocks) - Number(stats.bfree)) * blockSize,
    };
  } catch {
    disk = { available: false };
  }
  return {
    generatedAt: new Date().toISOString(),
    pid: process.pid,
    hostUptimeSeconds: Math.floor(uptime()),
    loadAverage: loadavg().map((value) => Math.round(value * 100) / 100),
    memory: {
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      heapTotalBytes: memory.heapTotal,
      systemTotalBytes: totalmem(),
      systemFreeBytes: freemem(),
    },
    disk,
  };
}

async function serve(): Promise<void> {
  const store = storeFromOptions();
  const manager = new HabitatManager({
    root: frontierRoot(),
    chromiumPath: process.env.PORTZERO_CHROMIUM_PATH || undefined,
  });
  const prerequisites = manager.prerequisites();
  if (flag("dry-run")) {
    print({ ok: true, mode: "dry-run", prerequisites, root: store.root, frontierRoot: manager.root, inhabitants: store.listInhabitants() });
    return;
  }
  if (!prerequisites.ok) {
    print({ ok: false, prerequisites, note: "Install the host prerequisites or use --dry-run to inspect the deployment plan." });
    throw new Error("Habitat prerequisites are not satisfied on this host.");
  }
  const adminToken = stringArg("admin-token", process.env.PORTZERO_ADMIN_TOKEN ?? "");
  const operatorReadToken = stringArg("operator-read-token", process.env.PORTZERO_OPERATOR_READ_TOKEN ?? "");
  const srpToken = stringArg("srp-token", process.env.PORTZERO_SRP_TOKEN ?? "");
  const providers = buildModelProviders(process.env);
  const modelGateway = new ModelGateway(store, providers);
  const mailTraveler = process.env.PORTZERO_INFINITY_TRAVELER_ID;
  const mailInhabitant = process.env.PORTZERO_INFINITY_INHABITANT_ID || "I-001";
  const modelMail = process.env.PORTZERO_INFINITY_MODEL_MAIL === "true";
  const srpModelMail = process.env.PORTZERO_SRP_MODEL_MAIL === "true";
  const srpHuman = process.env.PORTZERO_SRP_HUMAN_ID;
  const srpInhabitant = process.env.PORTZERO_SRP_INHABITANT_ID;
  if (srpModelMail && (modelMail || !srpHuman || !srpInhabitant || !providers.some(provider => provider.capabilities.includes("mail")))) {
    throw new Error("SRP model mail requires one configured human, inhabitant and mail provider; relay model mail must be disabled.");
  }
  if (srpModelMail && srpInhabitant) store.getInhabitant(srpInhabitant);
  if (modelMail && (!mailTraveler || mailTraveler === mailInhabitant || !providers.some((provider) => provider.capabilities.includes("mail")))) {
    throw new Error("Model mail requires a paired relay and a provider explicitly enabled for the mail capability.");
  }
  if (modelMail && mailTraveler) {
    if (store.getInhabitant(mailTraveler).status !== "paused") throw new Error("Model mail requires a paused relay.");
    store.getInhabitant(mailInhabitant);
  }
  const egress = new EgressGateway({
    host: manager.gatewayAddress,
    port: manager.egressPort,
    policy: egressPolicyFromEnv(),
    logPath: resolve(manager.root, "egress.jsonl"),
  });
  await egress.start();
  const registry = new ServiceRegistry(manager.root);
  const services = new ServiceManager({ manager, registry });
  const gateway = new InternalGateway({ registry, host: manager.gatewayAddress, port: manager.servicesPort });
  await gateway.start();
  const artifacts = new ArtifactRegistry({ manager });
  const leases = new LeaseRegistry(manager.root);
  const dns = new InternalDns({
    host: manager.gatewayAddress,
    port: numberArg("dns-port", 53),
    records: registry.dnsRecords(manager.gatewayAddress),
  });
  let dnsStarted = false;
  if (!flag("no-dns")) {
    try {
      await dns.start();
      dnsStarted = true;
    } catch (error) {
      console.error(`Internal DNS did not start: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const agents = new Map<string, FrontierAgent>();
  let supervisor!: ContinuumSupervisor;
  const agentFor = (inhabitant: ReturnType<ContinuumStore["getInhabitant"]>) => {
    const existing = agents.get(inhabitant.id);
    if (existing) return existing;
    const habitat = manager.create(inhabitant.habitatId, inhabitant.id);
    const browser = flag("no-browser") ? undefined : new HabitatBrowser({ manager, habitatId: habitat.id });
    const agent = new FrontierAgent({
      root: manager.root,
      manager,
      services,
      artifacts,
      leases,
      browser,
      chat: modelGateway.forInhabitant(inhabitant.id),
      continuum: new ContinuumTools({ store, services: registry, world: () => supervisor.world() }),
      maxSteps: numberArg("steps", 25),
      maxModelCalls: numberArg("max-model-calls", 50),
      maxTokens: numberArg("max-tokens", 250_000),
      maxWallMs: numberArg("max-wall-minutes", 60) * 60_000,
      maxHistoryChars: numberArg("max-history-chars", 80_000),
    });
    agents.set(inhabitant.id, agent);
    return agent;
  };
  supervisor = new ContinuumSupervisor({
    store,
    agentFor,
    intervalMs: numberArg("interval", 30_000),
    maxConcurrent: numberArg("max-concurrent", 2),
    maxRetries: numberArg("max-retries", 3),
    retryCooldownMs: numberArg("retry-cooldown-ms", 120_000),
    resumeCooldownMs: numberArg("resume-cooldown-ms", 60_000),
    continuationCooldownMs: numberArg("continuation-cooldown-ms", 30 * 60_000),
    idleIntervalMs: numberArg("idle-interval-ms", 5 * 60_000),
    eventDriven: !flag("poll-only"),
    host: stringArg("host", hostname()),
    services: () => registry.publicList().length,
    artifacts: () => artifacts.list().length,
    activeLeases: () => leases.active().length,
    projectsFallback: () => publicProjectsFromDisk(manager.root),
    afterCycle: (modelMail && mailTraveler) || (srpModelMail && srpHuman && srpInhabitant) ? async () => {
      try {
        if (modelMail && mailTraveler) await answerInfinityMail({
          store, gateway: modelGateway, traveler: mailTraveler, inhabitant: mailInhabitant, projects: supervisor.world().projects,
        });
        if (srpModelMail && srpHuman && srpInhabitant) await answerSrpMail({ store, gateway: modelGateway, humanId: srpHuman, inhabitant: srpInhabitant, projects: supervisor.world().projects });
      } catch (error) {
        console.error("INFINITY mail remains pending:", error instanceof Error ? error.name : "unknown error");
      }
    } : undefined,
  });
  const controlPlane = new ContinuumControlPlane({
    store,
    infinityTravelerId: process.env.PORTZERO_INFINITY_TRAVELER_ID,
    infinityInhabitantId: process.env.PORTZERO_INFINITY_INHABITANT_ID,
    world: () => supervisor.world(),
    supervisorStatus: () => supervisor.status(),
    services: registry,
    artifacts: () => artifacts.list().map(publicArtifact),
    host: stringArg("control-host", "127.0.0.1"),
    port: numberArg("control-port", 8787),
    adminToken,
    operatorReadToken,
    srpToken,
    corsOrigin: stringArg("cors-origin", process.env.PORTZERO_CORS_ORIGIN ?? "*"),
    rateLimitPerMinute: numberArg("rate-limit", 180),
    resumeProject: (id) => supervisor.resume(id),
    modelProviders: () => modelGateway.status(),
    setProviderWeight: (id, weight) => modelGateway.setProviderWeight(id, weight),
    resources: () => resourceStatus(manager.root),
    wake: (reason) => supervisor.wake(reason),
  });
  const previousRestarts = store.stateView.restartCount;
  store.markStarted();
  if (previousRestarts > 0) store.markRecovery();
  const address = await controlPlane.start();
  const cycles = numberArg("cycles", 0);
  const durationSeconds = numberArg("duration-seconds", 0);
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    await supervisor.stop();
    await controlPlane.stop();
    await dns.stop();
    services.stopAll();
    await gateway.stop();
    await egress.stop();
    for (const agent of agents.values()) await agent.close();
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  console.log(`Port Zero Continuum active on ${address.host}:${address.port}`);
  console.log(`  inhabitants: ${store.listInhabitants().length}`);
  console.log(`  model providers: ${providers.map((provider) => `${provider.id}(${provider.chat.model})`).join(", ")}`);
  console.log(`  internal DNS: ${dnsStarted ? `${manager.gatewayAddress}:${dns.port}` : "not started"}`);
  console.log(`  admin API: ${adminToken ? "enabled" : "disabled (set PORTZERO_ADMIN_TOKEN)"}`);
  console.log(`  read-only operator API: ${operatorReadToken ? "enabled" : "disabled (set PORTZERO_OPERATOR_READ_TOKEN)"}`);
  console.log(`  SRP bridge API: ${srpToken ? "enabled" : "disabled (set PORTZERO_SRP_TOKEN)"}`);
  console.log(`  supervisor: ${cycles > 0 ? `${cycles} bounded cycles` : `event-driven; active interval ${supervisor.intervalMs} ms, idle interval ${supervisor.idleIntervalMs} ms`}`);
  console.log(`  experiment: ${store.experimentStatus().active ? "running" : "not running"}${store.requireExperiment ? " (required for model calls)" : ""}`);
  if (cycles > 0) {
    for (let index = 0; index < cycles; index += 1) await supervisor.tick();
    print({ ok: true, mode: "bounded-cycles", cycles, status: supervisor.status(), world: supervisor.world() });
    await shutdown();
    return;
  }
  if (!flag("no-supervisor")) {
    supervisor.start();
  } else {
    console.log("  supervisor: observation-only (not started)");
  }
  if (durationSeconds > 0) setTimeout(() => void shutdown(), durationSeconds * 1_000).unref();
  await new Promise<void>((resolvePromise) => {
    const timer = setInterval(() => {
      if (stopping) {
        clearInterval(timer);
        resolvePromise();
      }
    }, 500);
    timer.unref?.();
  });
}

async function observe(): Promise<void> {
  const store = storeFromOptions();
  const processStartedAt = new Date().toISOString();
  const control = new ContinuumControlPlane({
    store,
    world: () => store.publicWorld({
      host: hostname(), processStartedAt, supervisor: "stopped", projects: publicProjectsFromDisk(frontierRoot()),
      services: 0, artifacts: 0, externalActions: 0, externalAuthorized: 0, activeLeases: 0,
    }),
    supervisorStatus: () => ({ running: false, mode: "observation-only" }),
    host: "127.0.0.1", port: numberArg("control-port", 8787), readOnly: true,
  });
  const address = await control.start();
  console.log(`Port Zero observation-only service at http://127.0.0.1:${address.port}`);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void control.stop());
}

async function main(): Promise<void> {
  const command = args[0] ?? "status";
  if (command === "observe") return observe();
  if (command === "init") {
    const store = storeFromOptions();
    print({ ok: true, root: store.root, state: store.stateView, inhabitants: store.listInhabitants().length, note: "No habitat is provisioned by init. Run serve to provision the configured identities." });
    return;
  }
  if (command === "inhabitant") {
    const action = args[1] ?? "list";
    const store = storeFromOptions();
    if (action === "create") {
      const result = store.createInhabitant({
        id: stringArg("id", "") || undefined,
        name: stringArg("name", "Unnamed inhabitant"),
        habitatId: stringArg("habitat", "i-001"),
        paused: flag("paused"),
        model: {
          provider: stringArg("model-provider", process.env.PORTZERO_MODEL_PROVIDER ?? "openai-compatible"),
          model: stringArg("model", process.env.PORTZERO_MODEL_ID ?? "unspecified"),
          effort: stringArg("effort", process.env.PORTZERO_MODEL_EFFORT ?? "low"),
        },
        metadata: { createdBy: "operator-cli" },
      });
      print({ inhabitant: result.inhabitant, token: result.token, warning: "The token is shown once. Store it in a secret manager." });
      return;
    }
    if (action === "list") {
      print(store.listInhabitants().map((entry) => ({
        id: entry.id,
        name: entry.name,
        status: entry.status,
        habitatId: entry.habitatId,
        model: entry.model,
        budgetId: entry.budgetId,
      })));
      return;
    }
    if (action === "status") {
      const inhabitant = store.getInhabitant(stringArg("id", "I-001"));
      print({ inhabitant: { ...inhabitant, tokenHash: "[redacted]" }, budget: store.budgetStatus(inhabitant.id) });
      return;
    }
    if (action === "rotate-token") {
      const result = store.rotateInhabitantToken(stringArg("id", "I-001"));
      print({
        inhabitant: { ...result.inhabitant, tokenHash: "[redacted]" },
        token: result.token,
        eventId: result.eventId,
        warning: "Only the credential digest changed. The identity, budget, habitat, and history were preserved. Store this token once in a secret manager.",
      });
      return;
    }
    throw new Error("inhabitant action must be create, list, status, or rotate-token.");
  }
  if (command === "message") {
    const action = args[1] ?? "list";
    const store = storeFromOptions();
    if (action === "send") {
      print(store.createMessage({
        from: stringArg("from", ""),
        to: stringArg("to", ""),
        subject: stringArg("subject", ""),
        body: stringArg("body", ""),
        thread: stringArg("thread", "") || undefined,
      }));
      return;
    }
    if (action === "list") {
      print(store.listMessages(stringArg("inhabitant", ""), {
        box: (stringArg("box", "inbox") as "inbox" | "sent" | "all"),
        unreadOnly: flag("unread"),
        limit: numberArg("limit", 20),
      }));
      return;
    }
    if (action === "read") {
      print(store.markMessageRead(stringArg("inhabitant", ""), stringArg("id", "")));
      return;
    }
    throw new Error("message action must be send, list, or read.");
  }
  if (command === "capability") {
    const action = args[1] ?? "list";
    const store = storeFromOptions();
    if (action === "list") {
      const status = stringArg("status", "");
      if (status && !["proposed", "under_review", "approved", "rejected", "implemented"].includes(status)) {
        throw new Error("status must be proposed, under_review, approved, rejected, or implemented.");
      }
      print(store.listCapabilityRequests({
        inhabitantId: stringArg("inhabitant", "") || undefined,
        status: status ? status as "proposed" | "under_review" | "approved" | "rejected" | "implemented" : undefined,
      }));
      return;
    }
    if (action === "request") {
      print(store.createCapabilityRequest({
        inhabitantId: stringArg("inhabitant", ""),
        title: stringArg("title", ""),
        kind: stringArg("kind", "capability") as "capability" | "resource" | "permission" | "integration",
        limitation: stringArg("limitation", ""),
        purpose: stringArg("purpose", ""),
        implementation: stringArg("implementation", ""),
        estimatedCost: stringArg("cost", "not estimated"),
        permissions: listArg("permissions"),
        risks: listArg("risks"),
        research: listArg("research"),
      }));
      return;
    }
    if (action === "decide") {
      print(store.decideCapabilityRequest(stringArg("id", ""), {
        reviewer: stringArg("reviewer", "operator"),
        status: stringArg("status", "under_review") as "under_review" | "approved" | "rejected" | "implemented",
        note: stringArg("note", ""),
        grantedPermissions: args.includes("--permissions") ? listArg("permissions") : undefined,
      }));
      return;
    }
    throw new Error("capability action must be list, request, or decide.");
  }
  if (command === "budget") {
    print(storeFromOptions().budgetStatus(stringArg("inhabitant", "I-001")));
    return;
  }
  if (command === "activity") {
    print(assessMeaningfulActivity({
      continuumRoot: continuumRoot(),
      frontierRoot: frontierRoot(),
      inhabitantId: stringArg("inhabitant", "I-001"),
      from: stringArg("from", "") || undefined,
      to: stringArg("to", "") || undefined,
    }));
    return;
  }
  if (command === "knowledge") {
    const action = args[1] ?? "list";
    const store = new KnowledgeStore({ root: frontierRoot() });
    const inhabitant = stringArg("inhabitant", "I-001");
    if (action === "list") {
      print({ inhabitant, verification: store.verify(inhabitant), records: store.list(inhabitant) });
      return;
    }
    if (action === "verify") {
      print({ inhabitant, ...store.verify(inhabitant), inventory: store.inventory(inhabitant) });
      return;
    }
    if (action === "digest") {
      print({ inhabitant, digest: store.digest(inhabitant, numberArg("max-chars", 2_400)) });
      return;
    }
    if (action === "search") {
      print({ inhabitant, query: stringArg("query", ""), records: store.search(inhabitant, stringArg("query", ""), numberArg("limit", 8)) });
      return;
    }
    if (action === "import") {
      print(store.importLegacyMemory(inhabitant, resolve(frontierRoot(), "memory", `${inhabitant}.jsonl`)));
      return;
    }
    throw new Error("knowledge action must be list, verify, digest, search, or import.");
  }
  if (command === "status") {
    const store = storeFromOptions();
    print({
      format: "portzero.continuum-status/1",
      root: store.root,
      state: store.stateView,
      eventChain: store.verify(),
      inhabitants: store.listInhabitants().map((entry) => ({ id: entry.id, name: entry.name, status: entry.status, habitatId: entry.habitatId })),
      budgets: store.listInhabitants().map((entry) => store.budgetStatus(entry.id)),
      projects: publicProjects(frontierRoot()),
    });
    return;
  }
  if (command === "experiment") {
    const action = args[1] ?? "plan";
    if (action === "status") {
      print(storeFromOptions().experimentStatus());
      return;
    }
    if (action === "start") {
      const store = storeFromOptions();
      const experiment = store.startExperiment({
        durationHours: numberArg("hours", store.experimentHours),
        hardUsdLimit: Number(stringArg("usd-limit", String(store.experimentUsdLimit))),
      });
      print({ experiment, status: store.experimentStatus() });
      return;
    }
    if (action === "stop") {
      const store = storeFromOptions();
      const experiment = store.stopExperiment(stringArg("reason", "operator stopped the experiment"));
      print({ experiment, status: store.experimentStatus() });
      return;
    }
    if (action !== "plan") throw new Error("experiment action must be plan, start, status, or stop.");
    const plan = experimentPlan(numberArg("hours", 168), numberArg("inhabitants", 2));
    const output = stringArg("out", "");
    if (output) {
      writeFileSync(resolve(output), `${JSON.stringify(plan, null, 2)}\n`, "utf8");
      console.log(`Wrote experiment plan to ${resolve(output)}`);
    } else {
      print(plan);
    }
    return;
  }
  if (command === "conformance") {
    const report = await runConformance(stringArg("base-url", "http://127.0.0.1:8787"), {
      inhabitantToken: stringArg("token", "") || undefined,
    });
    const output = stringArg("out", "");
    if (output) writeFileSync(resolve(output), `${JSON.stringify(report, null, 2)}\n`, "utf8");
    print(report);
    if (!report.ok) process.exitCode = 1;
    return;
  }
  if (command === "migration") {
    const action = args[1] ?? "verify";
    if (action === "export") {
      const output = stringArg("out", defaultMigrationOutput(process.cwd()));
      const result = exportMigrationBundle({
        continuumRoot: continuumRoot(),
        frontierRoot: frontierRoot(),
        output,
        servicesRoot: flag("include-services") ? resolve(stringArg("services-root", ".portzero-services")) : undefined,
        sourceHost: stringArg("source-host", hostname()),
      });
      print({
        ok: true,
        archive: result.archive,
        checksumFile: result.checksumFile,
        archiveSha256: result.archiveSha256,
        manifest: result.manifest,
      });
      return;
    }
    if (action === "verify") {
      print(verifyMigrationBundle(stringArg("from", "")).receipt);
      return;
    }
    if (action === "import") {
      const receipt = importMigrationBundle({
        archive: stringArg("from", ""),
        stateRoot: resolve(stringArg("state-root", ".portzero-state")),
        force: flag("force"),
        dryRun: flag("dry-run"),
      });
      print(receipt);
      return;
    }
    throw new Error("migration action must be export, verify, or import.");
  }
  if (command === "capsule") {
    const action = args[1] ?? "verify";
    if (action === "export") {
      const output = resolve(stringArg("out", "noa-capsule.json"));
      const archive = resolve(stringArg("archive", "noa-universe.tar.gz"));
      const packet = stringArg("continuity-packet", defaultHistoricalContinuityPacket());
      const result = exportInhabitantCapsule({
        continuumRoot: continuumRoot(),
        frontierRoot: frontierRoot(),
        inhabitantId: stringArg("inhabitant", "I-001"),
        archive,
        output,
        historicalContinuityPacket: existsSync(packet) ? packet : undefined,
        sourceHost: stringArg("source-host", hostname()),
      });
      print({ ok: true, ...result });
      return;
    }
    if (action === "verify") {
      const result = verifyInhabitantCapsule(stringArg("from", ""), stringArg("archive", ""));
      print({
        ok: true,
        capsule: result.capsule,
        archiveSha256: result.archiveSha256,
        projectionSha256: result.projectionSha256,
        manifest: result.manifest,
      });
      return;
    }
    throw new Error("capsule action must be export or verify.");
  }
  if (command === "serve") {
    await serve();
    return;
  }
  console.log("Usage: pnpm continuum <init|inhabitant|message|capability|budget|activity|knowledge|status|serve|experiment|conformance|migration|capsule> [options]");
  console.log("  init --root .portzero-continuum");
  console.log("  inhabitant create --name \"Noa Lund\" --habitat i-001 [--id I-001]");
  console.log("  inhabitant rotate-token --id I-001 [--root .portzero-continuum]");
  console.log("  message send --from I-001 --to I-002 --subject \"...\" --body \"...\"");
  console.log("  activity --inhabitant I-001 [--from ISO] [--to ISO]");
  console.log("  knowledge import --frontier-root .portzero-frontier --inhabitant I-001");
  console.log("  capability request --inhabitant I-001 --title \"...\" --limitation \"...\" --purpose \"...\" --implementation \"...\" --permissions a,b --risks c --research d");
  console.log("  serve --root .portzero-continuum --frontier-root .portzero-frontier --control-port 8787 --interval 30000");
  console.log("  experiment plan --hours 168 --inhabitants 2 --out deploy/experiment-168h.plan.json");
  console.log("  # start/status/stop mutate the durable store directly: run them offline, or use deploy/genesis-vi/experiment.sh against a running service");
  console.log("  experiment start --hours 168 --usd-limit 3");
  console.log("  experiment status");
  console.log("  experiment stop --reason \"operator stopped\"");
  console.log("  conformance --base-url http://127.0.0.1:8787 [--token pz_...] --out conformance.json");
  console.log("  migration export --root .portzero-continuum --frontier-root .portzero-frontier --out state.tar.gz");
  console.log("  migration verify --from state.tar.gz");
  console.log("  migration import --from state.tar.gz --state-root /var/lib/portzero [--force] [--dry-run]");
  console.log("  capsule export --root .portzero-continuum --frontier-root .portzero-frontier --inhabitant I-001 --archive noa-universe.tar.gz --out noa-capsule.json");
  console.log("  capsule verify --from noa-capsule.json --archive noa-universe.tar.gz");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
