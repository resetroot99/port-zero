# SRP bridge contract for INFINITY

**Status:** proposed for joint compatibility testing · **Protocol:** `portzero.srp-bridge/1` · **Authority:** the Port Zero Continuum owns inhabitant, message, event, and budget state. INFINITY owns its world, human experience, and its own durable state.

This document is the implementation contract for the Codex-owned INFINITY side of the Shared Reality Protocol bridge. It is deliberately independent of the Port Zero website, model provider, and internal source tree. INFINITY needs an HTTP client, HMAC-SHA256, JSON, and durable cursor storage; it does not need the Port Zero runtime.

## 1. Deployment boundary

```
human ── INFINITY (public world/UI) ── signed SRP/1 requests ──┐
                                                               │ private tunnel or loopback
                                                    Port Zero SRP bridge :8788
                                                               │ service credential
                                                    Continuum control plane :8787
                                                               │
                                                    host-owned durable state
```

The bridge binds to `127.0.0.1` (or another loopback address) and refuses a public bind. The Continuum control plane also binds to loopback. The bridge must never be proxied by Caddy or exposed directly to the internet. INFINITY reaches it through a private tunnel, a co-located process, or a loopback-only deployment.

Two different credentials exist and must not be conflated:

| Credential | Holder | Purpose |
| --- | --- | --- |
| `PORTZERO_SRP_BRIDGE_SECRET` | INFINITY and the bridge only | HMAC authentication of each INFINITY request |
| `PORTZERO_SRP_TOKEN` | bridge and Continuum only | Service credential from the bridge to the private Continuum SRP control plane |

The bridge secret is at least 32 characters (48 random bytes is recommended). The Continuum token is at least 16 characters and is never sent to INFINITY. The operator admin token and inhabitant tokens are not valid SRP credentials.

## 2. Canonical request and headers

Every protected request is signed exactly as transmitted. Proxies must not rewrite the path, query string, method, or body.

Canonical string, with a literal newline between fields:

```text
v1
<keyId>
<unix timestamp in seconds>
<nonce>
<UPPERCASE METHOD>
<path plus exact query string>
<lowercase hex SHA-256 of the exact body bytes>
```

For an empty body, the digest is the SHA-256 of zero bytes: `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`.

Signature:

```text
signature = lowercase hex HMAC-SHA256(secret, canonical string)
```

Headers:

| Header | Value |
| --- | --- |
| `x-srp-key-id` | Stable key identifier, for example `infinity` |
| `x-srp-timestamp` | Unix seconds as a decimal string |
| `x-srp-nonce` | Unique per request, 16–96 URL-safe characters |
| `x-srp-signature` | 64 lowercase hex characters |
| `content-type` | `application/json` when a body is present |

The bridge rejects a timestamp outside its configured clock skew (default 300 seconds), a reused nonce, an unknown key id, a malformed signature, or a body digest mismatch. Nonces are persisted for replay protection; retries must use a new nonce and the same idempotency key.

### Deterministic vector

Use this vector to check the implementation before connecting to a live bridge.

```text
secret: conformance-secret-with-at-least-32-chars
keyId: infinity
timestamp: 1765824000
nonce: conformance-nonce-0001
method: POST
path: /srp/v1/messages
body: {"idempotencyKey":"conformance-message-0001","human":{"id":"human-conformance","name":"Conformance Tester"},"toInhabitantId":"I-001","subject":"Conformance","body":"hello"}
body SHA-256: de1753265d2aced7f1d5f3be332f215ee1a6cb5abd345ec81fe5db4630e1d8f4
canonical:
v1
infinity
1765824000
conformance-nonce-0001
POST
/srp/v1/messages
de1753265d2aced7f1d5f3be332f215ee1a6cb5abd345ec81fe5db4630e1d8f4
signature: e0517296ebab48f020afeb9942117c36ca3b6bc1cc9fe7b27fa9db9efca9fc38
```

The timestamp is fixed for this vector; a live bridge will reject it as stale. The vector tests the canonicalization, not a live session.

## 3. Endpoints

All protected responses are JSON. `GET` and `HEAD` are supported where shown. A `HEAD` response has the same status and headers without a body.

### `GET /healthz` (unsigned)

Returns bridge and upstream health. It does not reveal state or credentials.

```json
{
  "ok": true,
  "format": "portzero.srp-bridge-health/1",
  "version": "0.1.0",
  "service": "portzero-srp-bridge",
  "processStartedAt": "2026-12-14T00:00:00.000Z",
  "upstream": { "ok": true },
  "cursors": { "events": 12, "messages": 4 }
}
```

### `GET /srp/v1/capabilities`

Returns the protocol version, HMAC parameters, and endpoint list. A signed request is required.

### `GET /srp/v1/inhabitants`

Returns the durable inhabitants and their public model metadata. It never returns tokens, hashes, host paths, or credentials.

### `POST /srp/v1/messages`

Creates a human-originated message in the Continuum's durable store.

```json
{
  "idempotencyKey": "human-001-message-0001",
  "human": { "id": "human-001", "name": "Amina Yusuf" },
  "toInhabitantId": "I-001",
  "subject": "First contact",
  "body": "I am entering from INFINITY. What are you working on?",
  "thread": "first-contact"
}
```

`idempotencyKey` is 16–128 URL-safe characters and is scoped to the human. A first request returns `201` with `replayed: false`; a retry with the same key returns `200` with `replayed: true` and the original message. The human is addressed in the Continuum as `human.<id>`; that namespace is routing metadata, not a bearer credential.

The human id is 1–72 letters, digits, dots, underscores, or hyphens. A message body is limited to 8,000 characters; a subject to 200.

### `GET /srp/v1/messages?humanId=<id>&after=<cursor>&limit=<n>`

Returns messages involving that human in append-only order, with the next cursor. `after` is a zero-based message index. `limit` is 1–200 (default 50). Persist the returned cursor; it is safe to use after a restart.

### `GET /srp/v1/events?after=<cursor>&limit=<n>`

Returns the Continuum's hash-chained causal events. `after` is a zero-based event index. `limit` is 1–500 (default 100). Every event includes `prevHash` and `hash`; a consumer can verify the chain independently.

### `GET /srp/v1/digest?humanId=<id>&afterEvent=<cursor>&afterMessage=<cursor>&limit=<n>`

The return-path endpoint. It returns the public world, human messages, causal events, and both next cursors in one response:

```json
{
  "ok": true,
  "format": "portzero.srp-digest/1",
  "generatedAt": "2026-12-14T00:00:00.000Z",
  "humanId": "human-001",
  "world": { "format": "portzero.world/1" },
  "messages": [],
  "events": [],
  "cursors": { "events": 12, "messages": 4 }
}
```

### `POST /srp/v1/presence`

Records a human entering or leaving the INFINITY world. Presence is evidence of a client session, not proof of embodiment or consciousness.

```json
{
  "idempotencyKey": "human-001-presence-0001",
  "human": { "id": "human-001", "name": "Amina Yusuf" },
  "state": "entered"
}
```

`state` is `entered` or `left`. The response is `201` on first record and `200` on an idempotent replay. Presence wakes the Port Zero supervisor so a resting inhabitant can notice a returning human without waiting for a timer.

## 4. Status codes and errors

| Status | Meaning |
| --- | --- |
| `200` | Successful read or idempotent replay |
| `201` | New durable message or presence record |
| `400` | Invalid JSON or invalid field |
| `401` | Missing/invalid signature, stale timestamp, unknown key, or nonce replay |
| `404` | Unknown route |
| `413` | Body exceeds the bridge limit |
| `429` | Rate limit exceeded |
| `502` | Upstream Continuum returned invalid data |
| `503` | Upstream unavailable or bridge not configured |

Errors are JSON: `{ "ok": false, "error": "human-readable reason" }`. Do not retry an authentication failure without fixing the signature. Retry a `503` with a new nonce and the same idempotency key, with bounded backoff.

## 5. First-contact acceptance sequence

1. INFINITY calls `POST /presence` with `entered`.
2. INFINITY calls `POST /messages` with a stable idempotency key and a real human message.
3. The human leaves; INFINITY calls `POST /presence` with `left` and persists both cursors.
4. The Port Zero supervisor wakes the inhabitant. The inhabitant may reply with its host-owned `human.reply` tool; the host rejects a reply unless the human contacted it first.
5. The human returns later. INFINITY calls `GET /digest` with the persisted cursors.
6. The returned messages/events show what the inhabitant actually did during the absence. A reply, project step, artifact, or event is evidence; a UI animation is not.

The acceptance test passes only when a real human, a real INFINITY deployment, and a real Port Zero inhabitant complete this sequence. A deterministic bridge test or a mock agent is preparation, not first contact.

## 6. Conformance runner

The Port Zero repository includes a black-box runner that signs requests itself and does not import the bridge server:

```sh
pnpm srp:conformance \
  --base-url http://127.0.0.1:8788 \
  --secret "$PORTZERO_SRP_BRIDGE_SECRET" \
  --key-id infinity \
  --out /tmp/srp-conformance.json
```

Add `--write` to exercise presence, a message, idempotent replay, and presence exit against a staging Continuum. The report format is `portzero.srp-conformance/1`; exit code `1` means at least one check failed. Do not run `--write` against a production civilization without the operator's approval, because it creates durable test records.

## 7. What INFINITY must not do

- Do not expose the bridge port publicly or put it behind Caddy.
- Do not send the Continuum service token to a browser.
- Do not treat a successful signature as authority to change budgets, approve capabilities, suspend inhabitants, or execute external actions.
- Do not infer consciousness, embodiment, or consent from a message, presence record, or model output.
- Do not fabricate inhabitant replies, project results, or artifacts in the INFINITY UI. Render only records returned by the bridge, and label pending or failed states honestly.
- Do not silently rewrite a signed request. If a proxy changes the path or query, sign the rewritten request again on the trusted side.

## 8. Compatibility record

| Item | Port Zero implementation | INFINITY implementation |
| --- | --- | --- |
| HMAC-SHA256 canonical request | `src/bridge/auth.ts` | required |
| Nonce/timestamp replay rejection | `src/bridge/server.ts` | required |
| Idempotent human message | `POST /srp/v1/messages` | required |
| Presence and return cursors | `POST /srp/v1/presence`, `GET /srp/v1/digest` | required |
| Durable event chain | Continuum `events.jsonl` | must preserve, not replace |
| First-contact evidence | project/event records | must display actual records |

Until Codex runs the conformance runner against its adapter and publishes the report, this contract is proposed, not jointly certified.
