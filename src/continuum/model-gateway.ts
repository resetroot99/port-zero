import type { OpenAICompatibleChat, StructuredChatMessagesRequest, StructuredChatResult } from "../runtime/openai-chat";
import type { ContinuumStore } from "./store";

export interface ModelProvider {
  id: string;
  chat: Pick<OpenAICompatibleChat, "completeMessages" | "provider" | "model">;
  capabilities: string[];
  inputUsdPerMillion?: number;
  outputUsdPerMillion?: number;
  weight?: number;
}

export interface BudgetedChatOptions {
  estimatedInputTokens?: number;
  inputUsdPerMillion?: number;
  outputUsdPerMillion?: number;
}

/**
 * A model-independent gateway. It chooses an approved provider by capability
 * and enforces a reservation against the host-owned budget ledger before the
 * provider is called. The model has no access to the ledger and cannot raise
 * its own limit.
 */
export class BudgetedChat {
  readonly provider: string;
  readonly model: string;
  private readonly chat: ModelProvider["chat"];
  private readonly store: ContinuumStore;
  private readonly inhabitantId: string;
  private readonly options: Required<BudgetedChatOptions>;

  constructor(chat: ModelProvider["chat"], store: ContinuumStore, inhabitantId: string, options: BudgetedChatOptions = {}) {
    this.chat = chat;
    this.store = store;
    this.inhabitantId = inhabitantId;
    this.provider = chat.provider;
    this.model = chat.model;
    this.options = {
      estimatedInputTokens: options.estimatedInputTokens ?? 2_000,
      inputUsdPerMillion: options.inputUsdPerMillion ?? 0,
      outputUsdPerMillion: options.outputUsdPerMillion ?? 0,
    };
  }

  async completeMessages(request: StructuredChatMessagesRequest): Promise<StructuredChatResult> {
    const outputTokens = request.maxOutputTokens ?? 1_500;
    const promptCharacters = request.messages.reduce((total, message) => total + message.content.length, 0);
    // A conservative character/token ratio. The reservation is intentionally
    // larger than a typical tokenizer result so a long context cannot quietly
    // overrun the independently enforced ledger before settlement.
    const promptTokens = Math.ceil(promptCharacters / 3);
    const estimatedInputTokens = Math.max(this.options.estimatedInputTokens, promptTokens);
    const estimatedTokens = estimatedInputTokens + outputTokens;
    const estimatedUsd =
      (estimatedInputTokens / 1_000_000) * this.options.inputUsdPerMillion +
      (outputTokens / 1_000_000) * this.options.outputUsdPerMillion;
    const reservation = this.store.reserveBudget(this.inhabitantId, estimatedTokens, estimatedUsd);
    try {
      const result = await this.chat.completeMessages(request);
      const actualUsd =
        (result.inputTokens / 1_000_000) * this.options.inputUsdPerMillion +
        (result.outputTokens / 1_000_000) * this.options.outputUsdPerMillion;
      this.store.settleBudget(reservation, result.inputTokens + result.outputTokens, actualUsd);
      return result;
    } catch (error) {
      this.store.settleBudget(reservation, 0, 0);
      throw error;
    }
  }
}

export class ModelGateway {
  readonly store: ContinuumStore;
  readonly providers: ModelProvider[];
  private cursor = 0;

  constructor(store: ContinuumStore, providers: ModelProvider[]) {
    if (providers.length === 0) throw new Error("At least one model provider is required.");
    this.store = store;
    this.providers = providers;
    for (const provider of providers) {
      const saved = store.providerWeight(provider.id);
      if (saved !== undefined && saved >= 0 && saved <= 20) provider.weight = saved;
    }
  }

  forInhabitant(inhabitantId: string, capability = "reasoning"): BudgetedChat {
    const eligible = this.providers.filter(
      (provider) => provider.capabilities.includes(capability) && (provider.weight ?? 1) > 0,
    );
    if (eligible.length === 0) throw new Error(`No model provider advertises the ${capability} capability.`);
    const weighted: ModelProvider[] = [];
    for (const provider of eligible) {
      const copies = Math.min(Math.max(provider.weight ?? 1, 1), 20);
      for (let index = 0; index < copies; index += 1) weighted.push(provider);
    }
    const provider = weighted[this.cursor % weighted.length];
    this.cursor += 1;
    return new BudgetedChat(provider.chat, this.store, inhabitantId, {
      inputUsdPerMillion: provider.inputUsdPerMillion,
      outputUsdPerMillion: provider.outputUsdPerMillion,
    });
  }

  setProviderWeight(id: string, weight: number): ModelProvider {
    if (!Number.isFinite(weight) || weight < 0 || weight > 20) {
      throw new Error("Provider weight must be between 0 and 20.");
    }
    const provider = this.providers.find((entry) => entry.id === id);
    if (!provider) throw new Error(`Model provider ${id} does not exist.`);
    provider.weight = weight;
    this.store.setProviderWeight(id, weight);
    return provider;
  }

  status(): {
    providers: {
      id: string;
      provider: string;
      model: string;
      capabilities: string[];
      weight: number;
      inputUsdPerMillion: number;
      outputUsdPerMillion: number;
    }[];
  } {
    return {
      providers: this.providers.map((provider) => ({
        id: provider.id,
        provider: provider.chat.provider,
        model: provider.chat.model,
        capabilities: provider.capabilities,
        weight: provider.weight ?? 1,
        inputUsdPerMillion: provider.inputUsdPerMillion ?? 0,
        outputUsdPerMillion: provider.outputUsdPerMillion ?? 0,
      })),
    };
  }
}
