import { describe, expect, it } from "vitest";
import { canonicalRequest, signRequest } from "./auth";

const secret = "conformance-secret-with-at-least-32-chars";
const body = '{"idempotencyKey":"conformance-message-0001","human":{"id":"human-conformance","name":"Conformance Tester"},"toInhabitantId":"I-001","subject":"Conformance","body":"hello"}';

describe("SRP canonical request", () => {
  it("matches the published deterministic vector", () => {
    const canonical = canonicalRequest({
      keyId: "infinity",
      timestamp: "1765824000",
      nonce: "conformance-nonce-0001",
      method: "POST",
      pathWithQuery: "/srp/v1/messages",
      body,
    });
    expect(canonical).toBe([
      "v1",
      "infinity",
      "1765824000",
      "conformance-nonce-0001",
      "POST",
      "/srp/v1/messages",
      "de1753265d2aced7f1d5f3be332f215ee1a6cb5abd345ec81fe5db4630e1d8f4",
    ].join("\n"));
    expect(signRequest(secret, {
      keyId: "infinity",
      timestamp: "1765824000",
      nonce: "conformance-nonce-0001",
      method: "POST",
      pathWithQuery: "/srp/v1/messages",
      body,
    }).signature).toBe("e0517296ebab48f020afeb9942117c36ca3b6bc1cc9fe7b27fa9db9efca9fc38");
  });

  it("binds the exact query string and body bytes", () => {
    const base = {
      keyId: "infinity",
      timestamp: "1765824000",
      nonce: "conformance-nonce-0002",
      method: "GET",
      pathWithQuery: "/srp/v1/digest?humanId=human-001&afterEvent=0",
      body: "",
    };
    expect(canonicalRequest(base)).not.toBe(canonicalRequest({ ...base, pathWithQuery: "/srp/v1/digest?humanId=human-001&afterEvent=1" }));
    expect(canonicalRequest(base)).not.toBe(canonicalRequest({ ...base, body: " " }));
  });
});
