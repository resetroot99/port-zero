import { createHash } from "node:crypto";
import type {
  Artifact,
  ArtifactTest,
  NousAgent,
} from "./types";
import { PROTOCOL_VERSION, RUNTIME_VERSION } from "./types";
import {
  OpenAICompatibleChat,
  type OpenAICompatibleChatOptions,
} from "./openai-chat";

export interface InventionTask {
  id: string;
  capabilityId: string;
  name: string;
  description: string;
  interface: string;
  publicTests: ArtifactTest[];
  hiddenTests: ArtifactTest[];
  constraints: string[];
}

/**
 * The first open-ended invention task. The model sees the public examples and
 * the interface, but not the held-out cases used by the engine. The code is
 * generated, statically constrained, executed in a bounded workspace, and
 * accepted only if every public and held-out case passes.
 */
export const INVENTION_TASKS: readonly InventionTask[] = [
  {
    id: "median",
    capabilityId: "compute.median",
    name: "Median of a sequence",
    description: "Compute the median of a numeric sequence, averaging the two middle values for an even-length sequence.",
    interface: "Define a pure JavaScript function `transform(input)` that accepts an array of numbers and returns a number.",
    publicTests: [
      { input: [1, 3, 5], expected: 3 },
      { input: [1, 2, 3, 4], expected: 2.5 },
    ],
    hiddenTests: [
      { input: [7, 1, 5, 3], expected: 4 },
      { input: [9], expected: 9 },
      { input: [-2, 0, 2], expected: 0 },
    ],
    constraints: [
      "Pure JavaScript only; no imports, packages, files, network, processes, timers, randomness, or console output.",
      "Do not include tests or a main routine; the engine appends its own harness.",
      "Return a number for every non-empty numeric input.",
      "Do not mutate the input array.",
    ],
  },
];

export interface InventionInput {
  tick: number;
  agent: NousAgent;
  task: InventionTask;
}

export interface InventionProposal {
  name: string;
  description: string;
  code: string;
  rationale: string;
  provider: string;
  model: string;
  promptHash: string;
  outputHash: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface InventionProvider {
  readonly provider: string;
  readonly model: string;
  invent(input: InventionInput): Promise<InventionProposal>;
}

const FORBIDDEN_PATTERNS: readonly [RegExp, string][] = [
  [/\brequire\s*\(/, "require()"],
  [/\bimport\s+/, "import"],
  [/\bprocess\b/, "process"],
  [/\bglobalThis\b/, "globalThis"],
  [/\beval\s*\(/, "eval()"],
  [/\bFunction\s*\(/, "Function()"],
  [/\bconsole\b/, "console"],
  [/\bfetch\s*\(/, "fetch()"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bsetTimeout\b/, "setTimeout"],
  [/\bsetInterval\b/, "setInterval"],
  [/\bDeno\b/, "Deno"],
  [/\bBun\b/, "Bun"],
  [/\b__dirname\b/, "__dirname"],
  [/\b__filename\b/, "__filename"],
  [/\bmodule\b/, "module"],
  [/\bexports\b/, "exports"],
  [/\bworker_threads\b/, "worker_threads"],
  [/\bchild_process\b/, "child_process"],
  [/\bnode:(fs|net|http|https|crypto|os|path|vm|worker_threads)\b/, "Node built-in module"],
];

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

export function validateInventionSource(code: string): string {
  const source = code.trim();
  if (source.length < 20) throw new Error("Invention code is too short to define a usable transform.");
  if (source.length > 12_000) throw new Error("Invention code exceeded the 12,000-character cap.");
  if (!/\b(function\s+transform\s*\(|(?:const|let|var)\s+transform\s*=)/.test(source)) {
    throw new Error("Invention code must define function transform(input).");
  }
  const withoutComments = stripComments(source);
  for (const [pattern, label] of FORBIDDEN_PATTERNS) {
    if (pattern.test(withoutComments)) throw new Error(`Invention code uses a forbidden construct: ${label}.`);
  }
  return source;
}

export function hashInventionCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function testHarness(tests: ArtifactTest[]): string {
  return `
const __portZeroTests = ${JSON.stringify(tests)};
const __portZeroResults = __portZeroTests.map((test, index) => {
  try {
    const actual = transform(test.input);
    const passed = typeof actual === "number" && typeof test.expected === "number"
      ? Math.abs(actual - test.expected) < 1e-9
      : JSON.stringify(actual) === JSON.stringify(test.expected);
    return { index, input: test.input, expected: test.expected, actual, passed };
  } catch (error) {
    return { index, input: test.input, expected: test.expected, error: String(error), passed: false };
  }
});
const __portZeroPassed = __portZeroResults.every((result) => result.passed);
console.log(JSON.stringify({ passed: __portZeroPassed, results: __portZeroResults }));
if (!__portZeroPassed) process.exitCode = 1;
`;
}

export function artifactFromProposal(
  proposal: InventionProposal,
  task: InventionTask,
  agent: NousAgent,
  tick: number,
  id: string,
): Artifact {
  const tests = [...task.publicTests, ...task.hiddenTests];
  const source = validateInventionSource(proposal.code);
  const code = `${source.trim()}\n${testHarness(tests)}`;
  return {
    id,
    name: proposal.name || task.name,
    version: "0.1.0",
    creatorId: agent.identity.id,
    createdAtTick: tick,
    capabilityId: task.capabilityId,
    language: "javascript",
    code,
    codeHash: hashInventionCode(code),
    tests,
    result: {
      passed: false,
      cases: tests.length,
      output: "not executed",
      durationMs: 0,
      isolation: "pending",
    },
    status: "failed",
    invention: {
      provider: proposal.provider,
      model: proposal.model,
      promptHash: proposal.promptHash,
      outputHash: proposal.outputHash,
      rationale: proposal.rationale,
      heldOutCases: task.hiddenTests.length,
    },
    provenance: {
      runtime: RUNTIME_VERSION,
      protocol: PROTOCOL_VERSION,
      synthesis: `model-authored:${task.id}`,
    },
  };
}

const INVENTION_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["name", "description", "code", "rationale"],
  properties: {
    name: { type: "string", minLength: 1, maxLength: 120 },
    description: { type: "string", minLength: 1, maxLength: 400 },
    code: { type: "string", minLength: 20, maxLength: 12_000 },
    rationale: { type: "string", minLength: 1, maxLength: 600 },
  },
};

const INVENTION_SYSTEM = [
  "You are a bounded program author for one computational inhabitant in Port Zero.",
  "Write working JavaScript that implements the requested pure function.",
  "You have no tools, no filesystem, no network, no authority to change the runtime, and no ability to grant permissions.",
  "Return only the JSON object required by the response schema.",
].join(" ");

function buildInventionPrompt(input: InventionInput): { system: string; user: string } {
  return {
    system: INVENTION_SYSTEM,
    user: JSON.stringify({
      protocol: "portzero.invention/1",
      tick: input.tick,
      author: {
        id: input.agent.identity.id,
        name: input.agent.identity.name,
        generation: input.agent.identity.generation,
        knownCapabilities: [...input.agent.knownCapabilities].sort(),
      },
      task: {
        id: input.task.id,
        capabilityId: input.task.capabilityId,
        name: input.task.name,
        description: input.task.description,
        interface: input.task.interface,
        publicExamples: input.task.publicTests,
        constraints: input.task.constraints,
      },
      rules: [
        "Return complete JavaScript source defining transform(input).",
        "The engine will append held-out tests that you cannot see.",
        "Do not print anything, import anything, or access the environment.",
        "Keep the implementation deterministic and side-effect free.",
      ],
    }),
  };
}

function validateProposal(value: unknown, provider: string, model: string, result: {
  promptHash: string;
  outputHash: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}): InventionProposal {
  if (!value || typeof value !== "object") throw new Error("Invention output is not a JSON object.");
  const output = value as Record<string, unknown>;
  const fields = ["name", "description", "code", "rationale"] as const;
  for (const field of fields) {
    if (typeof output[field] !== "string" || output[field].trim().length === 0) {
      throw new Error(`Invention field ${field} is missing or empty.`);
    }
  }
  if ((output.name as string).length > 120) throw new Error("Invention name exceeded the 120-character cap.");
  if ((output.description as string).length > 400) throw new Error("Invention description exceeded the 400-character cap.");
  if ((output.rationale as string).length > 600) throw new Error("Invention rationale exceeded the 600-character cap.");
  return {
    name: (output.name as string).trim(),
    description: (output.description as string).trim(),
    code: validateInventionSource(output.code as string),
    rationale: (output.rationale as string).trim(),
    provider,
    model,
    ...result,
  };
}

/**
 * The invention adapter is deliberately narrower than a general coding agent.
 * It receives one bounded task, returns one pure function, and has no tools or
 * execution authority. The runtime decides whether to execute and publish it.
 */
export class OpenAICompatibleInvention implements InventionProvider {
  readonly provider: string;
  readonly model: string;
  private readonly chat: OpenAICompatibleChat;

  constructor(options: OpenAICompatibleChatOptions) {
    this.chat = new OpenAICompatibleChat(options);
    this.provider = this.chat.provider;
    this.model = this.chat.model;
  }

  async invent(input: InventionInput): Promise<InventionProposal> {
    const { system, user } = buildInventionPrompt(input);
    const result = await this.chat.complete({
      schemaName: "portzero_invention",
      schema: INVENTION_SCHEMA,
      system,
      user,
      maxOutputTokens: 2_000,
    });
    let value: unknown;
    try {
      value = JSON.parse(result.content);
    } catch {
      throw new Error("Invention output was not valid JSON.");
    }
    return validateProposal(value, this.provider, this.model, {
      promptHash: result.promptHash,
      outputHash: result.outputHash,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
    });
  }
}

export function inventionFromEnv(env: NodeJS.ProcessEnv = process.env): OpenAICompatibleInvention {
  const baseUrl = env.PORTZERO_MODEL_BASE_URL ?? env.OPENAI_API_BASE;
  const apiKey = env.PORTZERO_MODEL_API_KEY ?? env.OPENAI_API_KEY ?? "";
  const model = env.PORTZERO_MODEL_ID;
  if (!baseUrl) throw new Error("Set PORTZERO_MODEL_BASE_URL (or OPENAI_API_BASE) before running the invention probe.");
  if (!model) throw new Error("Set PORTZERO_MODEL_ID before running the invention probe.");
  return new OpenAICompatibleInvention({
    baseUrl,
    apiKey,
    model,
    provider: env.PORTZERO_MODEL_PROVIDER ?? "openai-compatible",
    timeoutMs: Number.parseInt(env.PORTZERO_MODEL_TIMEOUT_MS ?? "30000", 10) || 30_000,
    maxOutputTokens: 2_000,
    reasoningEffort: env.PORTZERO_MODEL_EFFORT ?? "low",
  });
}
