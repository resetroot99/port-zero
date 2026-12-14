import { modelOptionsFromEnv } from "../runtime/model";
import { OpenAICompatibleChat } from "../runtime/openai-chat";
import type { ModelProvider } from "./model-gateway";

export function isLoopbackBaseUrl(baseUrl: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::|\/|$)/i.test(baseUrl);
}

function positivePrice(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

/**
 * Parse operator-supplied model providers. Loopback providers (for example an
 * Ollama or vLLM endpoint on the same machine) may be free. A non-loopback
 * provider must declare a positive current price, otherwise the hard budget
 * ledger cannot enforce a spending cap and startup is refused.
 */
export function buildModelProviders(env: NodeJS.ProcessEnv = process.env): ModelProvider[] {
  const raw = env.PORTZERO_MODELS_JSON;
  if (raw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("PORTZERO_MODELS_JSON must be valid JSON.");
    }
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("PORTZERO_MODELS_JSON must be a non-empty array.");
    return parsed.map((entry, index) => {
      if (!entry || typeof entry !== "object") throw new Error(`Model provider ${index} must be an object.`);
      const value = entry as Record<string, unknown>;
      const baseUrl = typeof value.baseUrl === "string" ? value.baseUrl : env.OPENAI_API_BASE;
      const model = typeof value.model === "string" ? value.model : env.PORTZERO_MODEL_ID;
      if (!baseUrl || !model) throw new Error(`Model provider ${index} requires baseUrl and model.`);
      const apiKey = typeof value.apiKey === "string"
        ? value.apiKey
        : typeof value.apiKeyEnv === "string"
          ? env[value.apiKeyEnv] ?? ""
          : env.PORTZERO_MODEL_API_KEY ?? env.OPENAI_API_KEY ?? "";
      const inputUsdPerMillion = positivePrice(value.inputUsdPerMillion);
      const outputUsdPerMillion = positivePrice(value.outputUsdPerMillion);
      const local = isLoopbackBaseUrl(baseUrl);
      if (!local && inputUsdPerMillion <= 0 && outputUsdPerMillion <= 0) {
        throw new Error(
          `Model provider ${String(value.id ?? `provider-${index + 1}`)} is remote but has no positive input/output price. ` +
          "Set current per-million prices so the hard spending cap can be enforced.",
        );
      }
      const chat = new OpenAICompatibleChat({
        baseUrl,
        apiKey,
        model,
        provider: typeof value.provider === "string" ? value.provider : `provider-${index + 1}`,
        timeoutMs: typeof value.timeoutMs === "number" ? value.timeoutMs : 60_000,
        maxOutputTokens: typeof value.maxOutputTokens === "number" ? value.maxOutputTokens : 1_500,
        maxContentChars: 32_768,
        maxResponseBytes: 262_144,
        reasoningEffort: typeof value.effort === "string" ? value.effort : env.PORTZERO_MODEL_EFFORT ?? "low",
      });
      return {
        id: typeof value.id === "string" ? value.id : `provider-${index + 1}`,
        chat,
        capabilities: Array.isArray(value.capabilities) ? value.capabilities.filter((item): item is string => typeof item === "string") : ["reasoning"],
        weight: typeof value.weight === "number" ? value.weight : 1,
        inputUsdPerMillion,
        outputUsdPerMillion,
      };
    });
  }
  const options = modelOptionsFromEnv(env);
  const inputUsdPerMillion = positivePrice(Number(env.PORTZERO_MODEL_INPUT_USD_PER_MILLION ?? "0"));
  const outputUsdPerMillion = positivePrice(Number(env.PORTZERO_MODEL_OUTPUT_USD_PER_MILLION ?? "0"));
  if (!isLoopbackBaseUrl(options.baseUrl) && inputUsdPerMillion <= 0 && outputUsdPerMillion <= 0) {
    throw new Error(
      "The default model provider is remote but PORTZERO_MODEL_INPUT_USD_PER_MILLION and PORTZERO_MODEL_OUTPUT_USD_PER_MILLION are both zero. " +
      "Set current prices, or use a loopback local endpoint for free inference.",
    );
  }
  const chat = new OpenAICompatibleChat({ ...options, maxContentChars: 32_768, maxResponseBytes: 262_144 });
  return [{
    id: "default",
    chat,
    capabilities: ["reasoning"],
    weight: 1,
    inputUsdPerMillion,
    outputUsdPerMillion,
  }];
}
