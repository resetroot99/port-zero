import { describe, expect, it } from "vitest";
import { buildModelProviders, isLoopbackBaseUrl } from "./provider-config";

describe("model provider configuration", () => {
  it("accepts a free loopback provider such as Ollama", () => {
    const providers = buildModelProviders({
      PORTZERO_MODELS_JSON: JSON.stringify([{
        id: "local",
        provider: "ollama",
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "local-model",
        capabilities: ["reasoning", "mail"],
        inputUsdPerMillion: 0,
        outputUsdPerMillion: 0,
      }]),
    });
    expect(providers).toHaveLength(1);
    expect(providers[0].chat.provider).toBe("ollama");
    expect(providers[0].inputUsdPerMillion).toBe(0);
    expect(providers[0].capabilities).toContain("mail");
  });

  it("rejects an unpriced remote provider and accepts an explicitly priced one", () => {
    expect(() => buildModelProviders({
      PORTZERO_MODELS_JSON: JSON.stringify([{
        id: "remote",
        baseUrl: "https://api.example.invalid/v1",
        model: "remote-model",
      }]),
    })).toThrow(/no positive input\/output price/);
    const providers = buildModelProviders({
      PORTZERO_MODELS_JSON: JSON.stringify([{
        id: "remote",
        baseUrl: "https://api.example.invalid/v1",
        model: "remote-model",
        inputUsdPerMillion: 0.1,
        outputUsdPerMillion: 0.4,
      }]),
    });
    expect(providers[0].inputUsdPerMillion).toBe(0.1);
    expect(providers[0].outputUsdPerMillion).toBe(0.4);
  });

  it("validates the default provider path too", () => {
    expect(() => buildModelProviders({
      PORTZERO_MODEL_BASE_URL: "https://api.example.invalid/v1",
      PORTZERO_MODEL_ID: "remote-model",
    })).toThrow(/default model provider is remote/);
    const local = buildModelProviders({
      PORTZERO_MODEL_BASE_URL: "http://localhost:8000/v1",
      PORTZERO_MODEL_ID: "local-model",
    });
    expect(local[0].chat.model).toBe("local-model");
    expect(local[0].inputUsdPerMillion).toBe(0);
  });

  it("recognizes loopback hosts only", () => {
    expect(isLoopbackBaseUrl("http://127.0.0.1:11434/v1")).toBe(true);
    expect(isLoopbackBaseUrl("http://localhost:8000/v1")).toBe(true);
    expect(isLoopbackBaseUrl("http://[::1]:8000/v1")).toBe(true);
    expect(isLoopbackBaseUrl("https://api.example.com/v1")).toBe(false);
  });
});
