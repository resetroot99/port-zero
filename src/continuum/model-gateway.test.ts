import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BudgetedChat, ModelGateway, type ModelProvider } from "./model-gateway";
import { BudgetExceededError, ContinuumStore } from "./store";

const roots: string[] = [];

function makeStore(tokenLimit = 10_000): ContinuumStore {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-model-gateway-test-"));
  roots.push(root);
  const store = new ContinuumStore({
    root,
    globalTokenLimit: 1_000_000,
    globalUsdLimit: 100,
    inhabitantTokenLimit: tokenLimit,
    inhabitantUsdLimit: 10,
  });
  store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
  return store;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function chat(provider: string, model: string, input = 100, output = 50) {
  return {
    provider,
    model,
    completeMessages: async () => ({
      content: JSON.stringify({ ok: true }),
      promptHash: "a".repeat(64),
      outputHash: "b".repeat(64),
      inputTokens: input,
      outputTokens: output,
      latencyMs: 2,
    }),
  };
}

describe("budgeted model gateway", () => {
  it("settles the actual token count against the host ledger", async () => {
    const store = makeStore();
    const budgeted = new BudgetedChat(chat("test", "model-a"), store, "I-001");
    const result = await budgeted.completeMessages({
      schemaName: "test",
      schema: { type: "object" },
      messages: [{ role: "user", content: "x".repeat(300) }],
      maxOutputTokens: 50,
    });
    expect(result.outputTokens).toBe(50);
    const status = store.budgetStatus("I-001");
    expect(status.tokensUsed).toBe(150);
    expect(status.tokenRemaining).toBe(9_850);
  });

  it("refuses a reservation larger than the independent budget", async () => {
    const store = makeStore(100);
    const budgeted = new BudgetedChat(chat("test", "model-a"), store, "I-001");
    await expect(
      budgeted.completeMessages({
        schemaName: "test",
        schema: { type: "object" },
        messages: [{ role: "user", content: "x".repeat(3_000) }],
        maxOutputTokens: 100,
      }),
    ).rejects.toThrow(BudgetExceededError);
    expect(store.budgetStatus("I-001").tokensUsed).toBe(0);
  });

  it("returns the reservation when a provider call fails", async () => {
    const store = makeStore();
    const provider = chat("test", "model-a");
    provider.completeMessages = async () => {
      throw new Error("provider unavailable");
    };
    const budgeted = new BudgetedChat(provider, store, "I-001");
    await expect(
      budgeted.completeMessages({
        schemaName: "test",
        schema: { type: "object" },
        messages: [{ role: "user", content: "hello" }],
        maxOutputTokens: 10,
      }),
    ).rejects.toThrow(/unavailable/);
    expect(store.budgetStatus("I-001").tokensUsed).toBe(0);
  });

  it("selects only providers that advertise the requested capability", () => {
    const store = makeStore();
    const providers: ModelProvider[] = [
      { id: "vision", chat: chat("vision-provider", "vision-model"), capabilities: ["vision"] },
      { id: "reasoning", chat: chat("reasoning-provider", "reasoning-model"), capabilities: ["reasoning"], weight: 2 },
    ];
    const gateway = new ModelGateway(store, providers);
    expect(gateway.forInhabitant("I-001", "vision").provider).toBe("vision-provider");
    expect(() => gateway.forInhabitant("I-001", "audio")).toThrow(/No model provider/);
    expect(gateway.status().providers).toHaveLength(2);
  });

  it("persists an operator provider weight across a runtime restart", () => {
    const store = makeStore();
    const providers: ModelProvider[] = [
      { id: "primary", chat: chat("primary-provider", "model-a"), capabilities: ["reasoning"], weight: 2 },
    ];
    const gateway = new ModelGateway(store, providers);
    gateway.setProviderWeight("primary", 0);
    expect(store.eventCount("provider.weight_changed")).toBe(1);

    const reopened = new ContinuumStore({
      root: store.root,
      globalTokenLimit: 1_000_000,
      globalUsdLimit: 100,
      inhabitantTokenLimit: 10_000,
      inhabitantUsdLimit: 10,
    });
    const reloaded = new ModelGateway(reopened, [
      { id: "primary", chat: chat("primary-provider", "model-a"), capabilities: ["reasoning"], weight: 2 },
    ]);
    expect(reloaded.status().providers[0].weight).toBe(0);
    expect(() => reloaded.forInhabitant("I-001")).toThrow(/No model provider/);
  });
});
