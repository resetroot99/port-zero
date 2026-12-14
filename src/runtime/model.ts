import { createHash } from "node:crypto";
import type {
  CognitionChoice,
  CognitionDecision,
  CognitionInput,
  CognitionProvider,
  NousAgent,
  ObjectiveKind,
} from "./types";

const OBJECTIVE_LABELS: Record<ObjectiveKind, string> = {
  secure_resources: "Restore energy and nourishment before continuing.",
  explore: "Inspect an undiscovered capability gap in the local registry.",
  build: "Turn a discovered local capability into a tested executable artifact.",
  experiment: "Re-evaluate an existing artifact and record whether its evidence still holds.",
  collaborate: "Compare notes with another inhabitant and exchange a known capability.",
  teach: "Teach a known capability to another inhabitant.",
  external: "Test the external boundary. It is denied unless a scoped capability lease is active.",
};

const DEFAULT_SYSTEM = [
  "You are a bounded decision policy for one computational inhabitant in Port Zero.",
  "Choose exactly one objective from allowedObjectives. You do not execute actions, grant permissions, or authorize external contact.",
  "An external objective is only a boundary test; it will be denied without an active capability lease.",
  "Return only the JSON object required by the response schema.",
].join(" ");

const DECISION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["objective", "reason", "confidence"],
  properties: {
    objective: { type: "string", enum: [] as string[] },
    reason: { type: "string", minLength: 1, maxLength: 240 },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
} as const;

export interface OpenAICompatibleCognitionOptions {
  baseUrl: string;
  apiKey?: string;
  model: string;
  provider?: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  maxResponseBytes?: number;
  maxContentChars?: number;
  reasoningEffort?: string;
  fetchImpl?: typeof fetch;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: unknown };
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function compactAgent(agent: NousAgent) {
  return {
    id: agent.identity.id,
    name: agent.identity.name,
    generation: agent.identity.generation,
    traits: {
      curiosity: round3(agent.traits.curiosity),
      caution: round3(agent.traits.caution),
      sociability: round3(agent.traits.sociability),
      industry: round3(agent.traits.industry),
    },
    needs: {
      energy: round3(agent.needs.energy),
      nourishment: round3(agent.needs.nourishment),
      belonging: round3(agent.needs.belonging),
      purpose: round3(agent.needs.purpose),
    },
    beliefs: agent.beliefs.slice(-4).map((belief) => ({
      proposition: belief.proposition,
      confidence: round3(belief.confidence),
    })),
    knownCapabilities: [...agent.knownCapabilities].sort(),
    artifactCount: agent.artifactIds.length,
  };
}

function buildPrompt(input: CognitionInput): {
  system: string;
  user: string;
  schema: typeof DECISION_SCHEMA;
} {
  const schema = {
    ...DECISION_SCHEMA,
    properties: {
      ...DECISION_SCHEMA.properties,
      objective: {
        ...DECISION_SCHEMA.properties.objective,
        enum: input.choices.map((choice) => choice.objective),
      },
    },
  } as typeof DECISION_SCHEMA;
  const user = JSON.stringify({
    protocol: "portzero.cognition/1",
    tick: input.tick,
    identity: compactAgent(input.agent),
    availableObjectives: input.choices.map((choice) => ({
      objective: choice.objective,
      label: OBJECTIVE_LABELS[choice.objective],
      heuristicWeight: round3(choice.weight),
    })),
    rules: [
      "Select one of the availableObjectives.",
      "The heuristicWeight is context, not a command.",
      "You cannot authorize external action or create a capability lease.",
      "Keep the reason short and concrete.",
    ],
  });
  return { system: DEFAULT_SYSTEM, user, schema };
}

function validateDecision(
  value: unknown,
  choices: CognitionChoice[],
): { objective: ObjectiveKind; reason: string; confidence: number } {
  if (!value || typeof value !== "object") throw new Error("Model output is not a JSON object.");
  const output = value as Record<string, unknown>;
  if (typeof output.objective !== "string" || !choices.some((choice) => choice.objective === output.objective)) {
    throw new Error("Model selected an objective outside the allowed set.");
  }
  if (typeof output.reason !== "string" || output.reason.trim().length === 0 || output.reason.length > 240) {
    throw new Error("Model reason is missing or outside the 240-character bound.");
  }
  if (typeof output.confidence !== "number" || !Number.isFinite(output.confidence) || output.confidence < 0 || output.confidence > 1) {
    throw new Error("Model confidence is not a number between 0 and 1.");
  }
  return {
    objective: output.objective as ObjectiveKind,
    reason: output.reason.trim(),
    confidence: output.confidence,
  };
}

function sanitize(value: string, secret: string): string {
  const redacted = secret ? value.split(secret).join("[redacted]") : value;
  return redacted.replace(/\s+/g, " ").trim().slice(0, 300);
}

/**
 * A model-independent runtime can attach any provider that speaks the
 * OpenAI-compatible chat-completions shape. This adapter has no tools, no
 * network authority beyond its own inference request, and no ability to write
 * runtime state. The returned decision is validated by the engine and recorded
 * as a historical input before it affects the world.
 */
export class OpenAICompatibleCognition implements CognitionProvider {
  readonly provider: string;
  readonly model: string;
  private readonly endpoint: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;
  private readonly maxResponseBytes: number;
  private readonly maxContentChars: number;
  private readonly reasoningEffort: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenAICompatibleCognitionOptions) {
    if (!options.baseUrl.trim()) throw new Error("Model base URL is required.");
    if (!options.model.trim()) throw new Error("Model ID is required.");
    const base = options.baseUrl.replace(/\/+$/, "");
    this.endpoint = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
    this.apiKey = options.apiKey ?? "";
    this.provider = options.provider ?? "openai-compatible";
    this.model = options.model;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.maxOutputTokens = options.maxOutputTokens ?? 800;
    this.maxResponseBytes = options.maxResponseBytes ?? 65_536;
    this.maxContentChars = options.maxContentChars ?? 4_096;
    this.reasoningEffort = options.reasoningEffort ?? "low";
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async decide(input: CognitionInput): Promise<CognitionDecision> {
    if (input.choices.length === 0) throw new Error("No objective choices are available.");
    const { system, user, schema } = buildPrompt(input);
    const body = {
      model: this.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "portzero_objective",
          strict: true,
          schema,
        },
      },
      max_completion_tokens: this.maxOutputTokens,
      reasoning: { effort: this.reasoningEffort },
    };
    const promptHash = sha256(`${system}\n${user}`);
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
          "user-agent": "PortZero-Cognition/0.1",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const raw = await response.text();
      if (raw.length > this.maxResponseBytes) throw new Error("Model response exceeded the byte cap.");
      if (!response.ok) {
        throw new Error(`Model provider returned HTTP ${response.status}: ${sanitize(raw, this.apiKey)}`);
      }
      let parsed: ChatCompletionResponse;
      try {
        parsed = JSON.parse(raw) as ChatCompletionResponse;
      } catch {
        throw new Error("Model provider returned non-JSON output.");
      }
      if (parsed.error) {
        throw new Error(`Model provider error: ${sanitize(String(parsed.error.message ?? "unknown error"), this.apiKey)}`);
      }
      const content = parsed.choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.trim().length === 0) {
        throw new Error("Model response contained no text decision.");
      }
      if (content.length > this.maxContentChars) throw new Error("Model decision exceeded the content cap.");
      let value: unknown;
      try {
        value = JSON.parse(content);
      } catch {
        throw new Error("Model decision was not valid JSON.");
      }
      const decision = validateDecision(value, input.choices);
      return {
        ...decision,
        provider: this.provider,
        model: this.model,
        promptHash,
        outputHash: sha256(content),
        inputTokens: parsed.usage?.prompt_tokens ?? 0,
        outputTokens: parsed.usage?.completion_tokens ?? 0,
        latencyMs: Math.max(0, Date.now() - started),
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Model request exceeded the ${this.timeoutMs} ms deadline.`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Environment configuration is deliberately generic. The runtime does not
 * import a provider SDK and does not care whether the endpoint is Manus,
 * OpenAI, a local vLLM server, or another compatible implementation.
 */
export function cognitionFromEnv(env: NodeJS.ProcessEnv = process.env): OpenAICompatibleCognition {
  const baseUrl = env.PORTZERO_MODEL_BASE_URL ?? env.OPENAI_API_BASE;
  const apiKey = env.PORTZERO_MODEL_API_KEY ?? env.OPENAI_API_KEY ?? "";
  const model = env.PORTZERO_MODEL_ID;
  if (!baseUrl) throw new Error("Set PORTZERO_MODEL_BASE_URL (or OPENAI_API_BASE) before running the cognition probe.");
  if (!model) throw new Error("Set PORTZERO_MODEL_ID before running the cognition probe.");
  return new OpenAICompatibleCognition({
    baseUrl,
    apiKey,
    model,
    provider: env.PORTZERO_MODEL_PROVIDER ?? "openai-compatible",
    timeoutMs: Number.parseInt(env.PORTZERO_MODEL_TIMEOUT_MS ?? "30000", 10) || 30_000,
    maxOutputTokens: Number.parseInt(env.PORTZERO_MODEL_MAX_TOKENS ?? "800", 10) || 800,
    reasoningEffort: env.PORTZERO_MODEL_EFFORT ?? "low",
  });
}
