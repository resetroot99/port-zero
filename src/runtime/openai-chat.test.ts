import { describe, expect, it } from "vitest";
import { OpenAICompatibleChat } from "./openai-chat";

describe("OpenAI-compatible multi-turn transport", () => {
  it("does not request unsupported thinking mode from Ollama", async () => {
    let body: Record<string, unknown> = {};
    const chat = new OpenAICompatibleChat({ baseUrl: "http://127.0.0.1:11434/v1", provider: "ollama", model: "local",
      fetchImpl: async (_url, init) => { body = JSON.parse(String(init?.body)); return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] })); } });
    await chat.completeMessages({ schemaName: "test", schema: { type: "object" }, messages: [{ role: "user", content: "test" }] });
    expect(body).not.toHaveProperty("reasoning");
  });
  it("forwards an ordered message history and preserves usage", async () => {
    let body: Record<string, unknown> | undefined;
    const chat = new OpenAICompatibleChat({
      baseUrl: "https://model.example/v1",
      apiKey: "secret",
      model: "test-model",
      maxContentChars: 16_384,
      fetchImpl: async (_url, init) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"action":"finish"}' } }],
            usage: { prompt_tokens: 42, completion_tokens: 7 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    const result = await chat.completeMessages({
      schemaName: "test_action",
      schema: { type: "object" },
      messages: [
        { role: "system", content: "system" },
        { role: "user", content: "first" },
        { role: "assistant", content: '{"action":"terminal.run"}' },
        { role: "user", content: "tool result" },
      ],
      maxOutputTokens: 500,
    });
    expect(result.content).toBe('{"action":"finish"}');
    expect(result.inputTokens).toBe(42);
    expect(result.outputTokens).toBe(7);
    expect(result.promptHash).toHaveLength(64);
    expect(body?.max_completion_tokens).toBe(500);
    expect(body?.messages).toEqual([
      { role: "system", content: "system" },
      { role: "user", content: "first" },
      { role: "assistant", content: '{"action":"terminal.run"}' },
      { role: "user", content: "tool result" },
    ]);
  });
});
