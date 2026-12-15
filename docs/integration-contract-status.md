# INFINITY and Continuum integration contract status

This document records the current implementation boundary; it does not claim that the two existing wire protocols are interchangeable or that a live encounter has passed. The proposed open-universe direction is recorded in [decision 0002](decisions/0002-open-universe.md); it does not change the current contracts or first-contact priority.

## Authorities and identity

INFINITY owns the Covenant, authenticated human session and world state. Continuum owns inhabitant identities, history, messages, projects and artifacts. The existing INFINITY authority pairs one Covenant UUID with a paused relay participant and one inhabitant. The relay is a scoped service identity, not the human or the inhabitant. The Continuum prohibits that credential from normal inhabitant routes.

## Existing transport paths

The INFINITY client currently calls the private `/api/integration/infinity/v1` route using a dedicated relay bearer credential. It uses a UUID request ID for message deduplication, a stable pair-derived thread, and an event offset plus hash to detect divergent history. Its SQLite cache records relationship, cursor and observed events. It reports stale or offline on transport loss and rejects pairing or cursor conflicts.

The separately implemented SRP path signs `/srp/v1/*` requests using HMAC, timestamp and nonce. The bridge authenticates to the Continuum with a separate service token. It has human messages, presence and digest cursors with idempotency. These are distinct endpoint contracts: the present INFINITY client does not sign SRP requests, and the SRP bridge does not implement the relay endpoint. Running both does not establish an integrated authentication chain.

An opt-in INFINITY-side SRP adapter now connects the existing Covenant-authenticated contact facade to the signing transport. A private SQLite cache persists message and event cursors, a verified event-chain head and recent paired messages, including inhabitant replies. Explicit game controls record entry and departure through the authenticated presence endpoint; abrupt browser closure is not recorded as a departure. The adapter and bearer relay are mutually exclusive configurations. Isolated tests exercise the real bridge and disposable Continuum; the reply was test-injected, not model-generated. This does not establish live first contact.

The Continuum supervisor also has an opt-in direct SRP model-mail path: set `PORTZERO_SRP_MODEL_MAIL=true`, `PORTZERO_SRP_HUMAN_ID` and `PORTZERO_SRP_INHABITANT_ID`, and configure a provider explicitly supporting `mail`. It is mutually exclusive with relay model mail. A bounded reply records model provenance and the generated text before delivery so an interrupted delivery can resume without a second inference. The message is marked read only after delivery. A manually triggered supervisor cycle using a local model passed the browser return flow with disposable identities and a restricted test habitat. The service's unattended operation, real Linux habitat, and restored inhabitants remain unverified.

Set `INFINITY_SRP_URL` to a numeric loopback HTTP origin and provide `INFINITY_SRP_KEY_ID`, `INFINITY_SRP_SECRET` (or systemd credential `srp-secret`), `INFINITY_SRP_COVENANT_ID`, `INFINITY_SRP_HUMAN_ID`, `INFINITY_SRP_HUMAN_NAME` and `INFINITY_SRP_INHABITANT_ID`. The authority stores its cache beside the configured database. Do not configure `INFINITY_PORT_ZERO_*` relay settings simultaneously. The adapter checks every event hash and predecessor from genesis and persists its cursor and head together. A legacy nonzero cursor without a verified head fails closed and requires operator review; it is not reset automatically. Do not use the restored state for integration tests.

## Reconciliation gate

Before choosing a single supported first-contact path, implement and test an explicit adapter or migrate the INFINITY client. Preserve Covenant authorization, participant identity, duplicate suppression, causal cursor validation, scoped visibility, private credentials and truthful stale/offline status. Specify how relay `message.sent` and SRP `human.message_received` retain their original semantics. Ensure replies include model provenance and preserve first-contact checker compatibility. Presence and project/artifact evidence must come from the authoritative source, not inferred from a client cache.

Until that work is complete, use neither a fixture nor the existence of these routes as proof of live SRP interoperability. The restored 35-event checkpoint must remain stopped and untouched by integration tests.
