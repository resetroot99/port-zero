import type {
  CognitionChoice,
  CognitionDecision,
  CognitionInput,
  CognitionProvider,
  NousAgent,
  ObjectiveKind,
} from "./types";
import {
  OpenAICompatibleChat,
  type OpenAICompatibleChatOptions,
} from "./openai-chat";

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

export type OpenAICompatibleCognitionOptions = OpenAICompatibleChatOptions;

interface DecisionValue {
  objective: ObjectiveKind;
  reason: string;
  confidence: number;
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
  schema: Record<string, unknown>;
} {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["objective", "reason", "confidence"],
    properties: {
      objective: {
        type: "string",
        enum: input.choices.map((choice) => choice.objective),
      },
      reason: { type: "string", minLength: 1, maxLength: 240 },
      confidence: { type: "number", minimum: 0, maximum: 1 },
    },
  };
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

function validateDecision(value: unknown, choices: CognitionChoice[]): DecisionValue {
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
  private readonly chat: OpenAICompatibleChat;

  constructor(options: OpenAICompatibleCognitionOptions) {
    this.chat = new OpenAICompatibleChat(options);
    this.provider = this.chat.provider;
    this.model = this.chat.model;
  }

  async decide(input: CognitionInput): Promise<CognitionDecision> {
    if (input.choices.length === 0) throw new Error("No objective choices are available.");
    const { system, user, schema } = buildPrompt(input);
    const result = await this.chat.complete({
      schemaName: "portzero_objective",
      schema,
      system,
      user,
    });
    let value: unknown;
    try {
      value = JSON.parse(result.content);
    } catch {
      throw new Error("Model decision was not valid JSON.");
    }
    const decision = validateDecision(value, input.choices);
    return {
      ...decision,
      provider: this.provider,
      model: this.model,
      promptHash: result.promptHash,
      outputHash: result.outputHash,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
    };
  }
}

/**
 * Environment configuration is deliberately generic. The runtime does not
 * import a provider SDK and does not care whether the endpoint is Manus,
 * OpenAI, a local vLLM server, or another compatible implementation.
 */
export function modelOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): OpenAICompatibleChatOptions {
  const baseUrl = env.PORTZERO_MODEL_BASE_URL ?? env.OPENAI_API_BASE;
  const apiKey = env.PORTZERO_MODEL_API_KEY ?? env.OPENAI_API_KEY ?? "";
  const model = env.PORTZERO_MODEL_ID;
  if (!baseUrl) throw new Error("Set PORTZERO_MODEL_BASE_URL (or OPENAI_API_BASE) before running a model probe.");
  if (!model) throw new Error("Set PORTZERO_MODEL_ID before running a model probe.");
  return {
    baseUrl,
    apiKey,
    model,
    provider: env.PORTZERO_MODEL_PROVIDER ?? "openai-compatible",
    timeoutMs: Number.parseInt(env.PORTZERO_MODEL_TIMEOUT_MS ?? "30000", 10) || 30_000,
    maxOutputTokens: Number.parseInt(env.PORTZERO_MODEL_MAX_TOKENS ?? "800", 10) || 800,
    reasoningEffort: env.PORTZERO_MODEL_EFFORT ?? "low",
  };
}

export function cognitionFromEnv(env: NodeJS.ProcessEnv = process.env): OpenAICompatibleCognition {
  return new OpenAICompatibleCognition(modelOptionsFromEnv(env));
}
