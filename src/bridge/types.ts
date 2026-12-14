export const SRP_BRIDGE_PROTOCOL = "portzero.srp-bridge/1";
export const SRP_BRIDGE_VERSION = "0.1.0";

export interface SrpBridgeConfig {
  host: string;
  port: number;
  upstreamUrl: string;
  upstreamToken: string;
  secret: string;
  keyId: string;
  statePath: string;
  bodyLimitBytes: number;
  clockSkewSeconds: number;
  requestTimeoutMs: number;
  rateLimitPerMinute: number;
}

export interface SignedHeaders {
  keyId: string;
  timestamp: string;
  nonce: string;
  signature: string;
}

export interface HumanIdentity {
  id: string;
  name: string;
}

export interface HumanMessageRequest {
  idempotencyKey: string;
  human: HumanIdentity;
  toInhabitantId: string;
  subject: string;
  body: string;
  thread?: string;
}

export interface PresenceRequest {
  idempotencyKey: string;
  human: HumanIdentity;
  state: "entered" | "left";
}

export interface IdempotentRecord {
  at: string;
  status: number;
  response: Record<string, unknown>;
}

export interface HumanRecord extends HumanIdentity {
  firstSeenAt: string;
  lastSeenAt: string;
  presence: "unknown" | "entered" | "left";
}

export interface BridgeState {
  format: "portzero.srp-bridge-state/1";
  version: string;
  createdAt: string;
  updatedAt: string;
  nonces: Record<string, number>;
  idempotency: Record<string, IdempotentRecord>;
  humans: Record<string, HumanRecord>;
}
