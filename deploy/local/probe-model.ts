import { OpenAICompatibleChat } from "../../src/runtime/openai-chat";

const [model, port = "11434", ...extra] = process.argv.slice(2);
if (!model || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535 || extra.length) {
  console.error("Usage: node --import tsx deploy/local/probe-model.ts MODEL_ID [LOCAL_PORT]");
  process.exit(2);
}

const chat = new OpenAICompatibleChat({
  baseUrl: `http://127.0.0.1:${port}/v1`,
  provider: "local-probe",
  model,
  timeoutMs: 30_000,
  maxOutputTokens: 160,
  fetchImpl: (input, init) => fetch(input, { ...init, redirect: "error" }),
});

try {
  const result = await chat.complete({
    schemaName: "local_runtime_check",
    schema: {
      type: "object", required: ["answer"], additionalProperties: false,
      properties: { answer: { type: "integer" } },
    },
    system: "Perform the small arithmetic check. Return only the requested JSON object.",
    user: "What is 17 plus 25?",
  });
  const parsed = JSON.parse(result.content);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed) ||
      Object.keys(parsed).length !== 1 || parsed.answer !== 42) {
    throw new Error("Model output did not pass the structured arithmetic check.");
  }
  console.log(JSON.stringify({
    ok: true,
    model,
    endpoint: `http://127.0.0.1:${port}/v1/chat/completions`,
    latencyMs: result.latencyMs,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
  }));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Local model probe failed.");
  process.exitCode = 1;
}
