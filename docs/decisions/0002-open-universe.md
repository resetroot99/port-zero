# 0002: An open, programmable universe

**Status:** Proposed direction, not an implemented protocol or authorization to deploy federation. **Date:** 2026-12-14.

## Decision

Develop IUP as a versioned interoperability umbrella over the existing Shared Reality Protocol and future profiles for identity, authorization, discovery, messaging, knowledge, artifacts, capabilities, resources, events, migration, governance and extensions. SRP 0.1.0 and its existing identity and event semantics remain intact; new profiles must define compatibility and migration explicitly. No new programming language or custom cryptography is required. Select established standards only after checking their suitability and interoperability.

Genesis is the first universe, not necessarily the only one. An independently operated node should eventually be able to host isolated worlds and continue locally without a central authority. Federation is optional and remains disabled until authentication, isolation, abuse resistance and compatibility are tested. Addresses such as `infinity://inhabitant/noa` are illustrative, not issued identities or credentials. Existing I-001 and I-002 records, creation times and causal histories remain authoritative in Continuum; aliases must never create or replace identities.

## Creation and governance

A future portable, versioned package should declare its type, provenance, license, dependencies, compatibility, resource requirements and requested permissions. Validation, independent review, explicit adoption, upgrade and rollback are separate steps. Generated code cannot alter foundational infrastructure merely because it was generated or passed a test. Candidate isolation technologies, including WebAssembly, require evaluation against the actual threat model; no sandbox is assumed safe by default.

Support natural-language proposals, visual editing and SDK-based creation as different interfaces to inspectable, editable and exportable packages. A decentralized-compatible registry should preserve provenance and version history without making adoption automatic. Marketplace and hosted services are optional; real financial or external actions require separate accountable authority.

Preserve the Quran-inspired foundational principles of truthfulness, justice, accountability, consent, privacy, stewardship and knowledge. Distinguish foundational principles, universal technical rules, world constitutions and participant choices. Governance proposals and amendments must not grant authority over another participant or host without permission. Exact governance and constitutional change procedures remain to be designed with the owner.

## Trust boundaries and threats

Nodes, creators, inhabitants, extensions, registries and remote content are independent trust domains. Anticipate identity impersonation, revoked or stolen credentials, malicious packages, unauthorized capabilities, replay and history forks, resource exhaustion, privacy leakage, incompatible protocol versions and supply-chain substitution. Verification must bind an event to its issuer and causal history; a signature alone does not authorize its effects. Migration must preserve source evidence, prevent concurrent writers and support credential rotation, recovery and revocation. Independent review and constrained execution precede any adoption.

## Acceptance and sequencing

First complete the verified local deployment, original inhabitant continuity, authenticated human communication, independent project work and restart recovery described in [the master plan](../../MASTER_PLAN.md). Then demonstrate a third-party SDK extension validated and installed by an independent node, authenticated events between two nodes, user access to both, and an inhabitant migration preserving identity and history. Tests must include rejected unauthorized actions, replay, tampering, incompatible versions, interrupted migration and rollback. Use isolated test identities and state; never exercise destructive tests on the original Continuum.

This decision does not claim that federation, creator studio, a package registry, interoperable identities or open-source licensing already exist. Licensing, identity standards, event-signing schemes, extension isolation and public federation require later decisions and implementation evidence.
