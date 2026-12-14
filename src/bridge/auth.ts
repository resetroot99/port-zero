import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { SignedHeaders } from "./types";

export interface CanonicalRequestInput {
  keyId: string;
  timestamp: string;
  nonce: string;
  method: string;
  pathWithQuery: string;
  body: Buffer | string;
}

export interface VerifyRequestInput extends CanonicalRequestInput {
  secret: string;
  signature: string;
  nowMs?: number;
  clockSkewSeconds?: number;
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
}

export function bodyDigest(body: Buffer | string): string {
  return createHash("sha256").update(body).digest("hex");
}

/**
 * The canonical string is deliberately small and explicit. Both sides must use
 * the exact method, path, and query string that are transmitted; no proxy is
 * allowed to rewrite a signed SRP request.
 */
export function canonicalRequest(input: CanonicalRequestInput): string {
  return [
    "v1",
    input.keyId,
    input.timestamp,
    input.nonce,
    input.method.toUpperCase(),
    input.pathWithQuery,
    bodyDigest(input.body),
  ].join("\n");
}

export function signRequest(
  secret: string,
  input: Omit<CanonicalRequestInput, "keyId"> & { keyId: string },
): SignedHeaders {
  const signature = createHmac("sha256", secret).update(canonicalRequest(input)).digest("hex");
  return {
    keyId: input.keyId,
    timestamp: input.timestamp,
    nonce: input.nonce,
    signature,
  };
}

export function verifyRequest(input: VerifyRequestInput): VerifyResult {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(input.keyId)) return { ok: false, reason: "invalid key id" };
  if (!/^[0-9]{1,12}$/.test(input.timestamp)) return { ok: false, reason: "invalid timestamp" };
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{15,95}$/.test(input.nonce)) return { ok: false, reason: "invalid nonce" };
  if (!/^[0-9a-f]{64}$/.test(input.signature)) return { ok: false, reason: "invalid signature encoding" };

  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1_000);
  const timestamp = Number.parseInt(input.timestamp, 10);
  const skew = Math.max(1, input.clockSkewSeconds ?? 300);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > skew) {
    return { ok: false, reason: "timestamp outside the allowed clock skew" };
  }

  const expected = createHmac("sha256", input.secret).update(canonicalRequest(input)).digest();
  const provided = Buffer.from(input.signature, "hex");
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    return { ok: false, reason: "signature mismatch" };
  }
  return { ok: true };
}

export function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const value = headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
