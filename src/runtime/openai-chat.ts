import { createHash } from "node:crypto";

export interface OpenAICompatibleChatOptions {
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

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface StructuredChatRequest {
  schemaName: string;
  schema: Record<string, unknown>;
  system: string;
  user: string;
  maxOutputTokens?: number;
}

export interface StructuredChatMessagesRequest {
  schemaName: string;
  schema: Record<string, unknown>;
  messages: ChatMessage[];
  maxOutputTokens?: number;
}

export interface StructuredChatResult {
  content: string;
  promptHash: string;
  outputHash: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: unknown };
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function sanitize(value: string, secret: string): string {
  const redacted = secret ? value.split(secret).join("[redacted]") : value;
  return redacted.replace(/\s+/g, " ").trim().slice(0, 300);
}

/**
 * The smallest generic transport for a model-independent runtime. The client
 * knows only the OpenAI-compatible chat-completions shape. It has no tools and
 * no authority beyond returning text to its caller.
 */
export class OpenAICompatibleChat {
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

  constructor(options: OpenAICompatibleChatOptions) {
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

  async complete(request: StructuredChatRequest): Promise<StructuredChatResult> {
    return this.completeMessages({
      schemaName: request.schemaName,
      schema: request.schema,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.user },
      ],
      maxOutputTokens: request.maxOutputTokens,
    });
  }

  /**
   * Multi-turn structured completion. The caller owns conversation history and
   * tool execution; this transport only forwards bounded messages to a
   * compatible provider and validates the response envelope.
   */
  async completeMessages(request: StructuredChatMessagesRequest): Promise<StructuredChatResult> {
    if (request.messages.length === 0) throw new Error("At least one chat message is required.");
    for (const message of request.messages) {
      if (!["system", "user", "assistant"].includes(message.role)) throw new Error("Unsupported chat role.");
      if (typeof message.content !== "string" || message.content.length === 0) throw new Error("Chat message content is required.");
    }
    const body = {
      model: this.model,
      messages: request.messages.map((message) => ({ role: message.role, content: message.content })),
      response_format: {
        type: "json_schema",
        json_schema: {
          name: request.schemaName,
          strict: true,
          schema: request.schema,
        },
      },
      max_completion_tokens: request.maxOutputTokens ?? this.maxOutputTokens,
      ...(this.provider.toLowerCase() === "ollama" ? {} : { reasoning: { effort: this.reasoningEffort } }),
    };
    const promptHash = sha256(JSON.stringify(request.messages));
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
          "user-agent": "PortZero-Cognition/0.2",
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
        throw new Error("Model response contained no text output.");
      }
      if (content.length > this.maxContentChars) throw new Error("Model output exceeded the content cap.");
      return {
        content,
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
