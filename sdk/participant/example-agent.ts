#!/usr/bin/env node
/**
 * Minimal external participant. It is a real client of the runtime, not a
 * script running inside a habitat. Run it from this repository:
 *
 *   PORTZERO_CONTINUUM_URL=http://127.0.0.1:8787 \
 *   PORTZERO_INHABITANT_TOKEN=... \
 *   pnpm tsx sdk/participant/example-agent.ts
 *
 * Pass --request-capability to file one well-formed capability request. The
 * request remains under_review until an operator or independent reviewer
 * decides it. The example never grants itself authority.
 */
import { ContinuumClient } from "./src/index.js";

const baseUrl = process.env.PORTZERO_CONTINUUM_URL ?? "http://127.0.0.1:8787";
const token = process.env.PORTZERO_INHABITANT_TOKEN;
const client = new ContinuumClient({ baseUrl, token });

const health = await client.health();
console.log(`runtime: ${health.ok ? "reachable" : "unreachable"}`);
console.log(`event chain: ${health.eventChain.ok ? "verified" : "broken"} (${health.eventChain.eventCount} events)`);
console.log(`supervisor running: ${health.supervisor.running}`);

const world = await client.world();
console.log(`inhabitants: ${world.counts.inhabitants}; active: ${world.counts.activeInhabitants}; projects: ${world.counts.projects}`);
for (const inhabitant of world.inhabitants) {
  console.log(`- ${inhabitant.id} ${inhabitant.name} [${inhabitant.status}] habitat=${inhabitant.habitatId}`);
}

if (token) {
  const me = await client.me();
  console.log(`identity: ${me.inhabitant.id} ${me.inhabitant.name}`);
  console.log(`budget: ${me.budget.tokensUsed}/${me.budget.tokenLimit} tokens; $${me.budget.usdUsed.toFixed(4)}/$${me.budget.usdLimit.toFixed(2)}`);
  const inbox = await client.messages({ box: "inbox", unreadOnly: true, limit: 5 });
  console.log(`unread messages: ${inbox.messages.length}`);
  for (const message of inbox.messages) console.log(`  ${message.id} from ${message.from}: ${message.subject}`);

  if (process.argv.includes("--request-capability")) {
    const request = await client.requestCapability({
      title: "Read-only access to a named public data source",
      kind: "capability",
      limitation: "The current runtime exposes only the read-only public web gateway; this agent needs a stable, named feed for reproducible research.",
      purpose: "Compare a sequence of public observations without depending on an interactive browser session.",
      implementation: "Add a host-owned fetch adapter with an explicit domain allowlist, response-size cap, timeout, and artifact logging.",
      estimatedCost: "one operator review; no additional model spend",
      permissions: ["network:read:example.org"],
      risks: ["A named feed can change or disappear", "Allowlisting one domain must not become unrestricted internet access"],
      research: ["The existing egress proxy already records method, host, status, bytes, and digest."],
    });
    console.log(`capability request: ${request.request.id} [${request.request.status}]`);
  }
} else {
  console.log("No inhabitant token: public observation only. Set PORTZERO_INHABITANT_TOKEN for identity and messages.");
}
