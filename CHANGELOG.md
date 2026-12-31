# Changelog

## Unreleased

## 1.5.0 — 2026-12-31

Projects keep protocol 1.4.0 and need no migration. A 1.4.x CLI still rejects a
session that has branches, so everyone who shares rooms across Git branches
needs to update.

- Keep a session valid when two branches, or two agents at once, write to it.
  Before, merging them left duplicate sequence numbers, and every later write
  failed with `INVALID_STATE`. Projects already in that state become valid
  without edits. A missing event is still an error.
- Join the branches of a room with its next message, through the new optional
  `causal.merge_parents`.
- Return messages that arrive from another branch in `conversation inbox` and
  `conversation wait --after`, even when they are older than the event given.
  Results include `next_after`, the value to pass on the next read.
- Accept a relayed event when the receiver wrote to the same session meanwhile.
- Let a write proceed when it does not depend on a damaged file, and name the
  file in `state_damage`. Handoffs still require undamaged state, and a damaged
  manifest, project state or lock, or a possible secret, still stops everything.
- List damaged files in `ahp status` and `ahp context` instead of failing.
- Seal decisions when they are accepted, and report an accepted decision that was
  edited by hand. Decisions without a seal stay valid; an edit to one is
  reported until it is committed.
- Require existing evidence to mark project state or a record as `VERIFIED`
  (`ahp project state --confidence VERIFIED --evidence EVD-ID`), to pass QA, and
  for `EXECUTED` or `VERIFIED` events. Claims already stored stay valid and
  appear under `notices`.
- `ahp setup` on a project that already has AHP+ no longer exits with an error
  because the project has newer commits or a damaged note. It lists them under
  `attention`.
- Write new state files in one step, so another agent never reads half of one.

Documentation:

- Mark `SPECIFICATION.md` as the stable 1.4.0 specification and state that CLI
  patch releases must not change protocol semantics or schema versions.
- Specify shared conversation rooms normatively (section 9.5), including the
  reserved `CONVERSATION_CLOSED` event type, and add the matching conformance
  requirement.
- Merge the duplicated 1.4.0 changelog heading.

## 1.4.3 — 2026-11-23

- `setup` installs the project-local package on Windows. npm there is
  `npm.cmd`, which Node does not start without a shell, so every Windows setup
  stopped at `spawnSync npm ENOENT`. npm's own script now runs under the same
  Node: the one npx came with, the one beside this Node, or one on `PATH`.

## 1.4.2 — 2026-10-02

- Stop the secret scan from flagging ordinary file names. A token such as
  `sk-…`, `rk-…`, `ghp_…` or `AKIA…` now has to start at a word boundary, so
  `work-detail-desktop-scrolled.png` no longer reads as an `rk-` key and no
  longer blocks `ahp project verify`. Real-looking keys are still flagged.

## 1.4.1 — 2026-09-04

- Ensure `npx @jossuealcala/ahp-plus setup .` clears npm-exec temporary
  prefix variables before its nested installation, so AHP+ is pinned in the
  selected project even when that project previously had no `package.json`.

## 1.4.0 — 2026-09-03

- Make `setup` safe for Git repositories without a pre-existing `package.json`:
  create a minimal private manifest before npm installation so the package is
  pinned in the project rather than resolved from a parent directory.
- Align the first-installation guides with the 1.4 one-command setup and show
  the single-IDE `--platforms` option.
- Add `conversation` rooms for durable multi-turn project discussion across
  MCP-enabled IDE chats: open rooms, causal messages, per-participant inboxes,
  and explicit long polling. The feature deliberately does not inject text into
  a different IDE's native chat or wake an idle agent.
- Start AHP+ 1.4 as `1.4.0-dev.0` with one-command project setup, automatic
  Codex/Claude MCP configuration, safe protocol upgrade, and idempotent device
  identity provisioning.
- Add bounded one-hop read-only consultation between Codex and Claude with
  causally fingerprinted `CONSULT_REQUEST` and `CONSULT_RESPONSE` events.
- Add Ed25519 device signatures, X25519/HKDF-SHA256 key agreement,
  AES-256-GCM encrypted envelopes, and receiver-signed delivery receipts.
- Add file and HTTP/HTTPS secure carriers plus a bundled immutable-object hub;
  require TLS outside loopback and protected external bearer-token files.

- Start AHP+ 1.3 with an intent-catalogued CLI and backward-compatible command
  aliases for terminal and IDE chat operation.
- Add per-message EVT fingerprints, authenticated RLY envelopes, a persistent
  reference file channel, idempotent replay/reconnect behavior, and separately
  fingerprinted RCP receiver receipts.
- Make the relay security boundary explicit: HMAC-SHA256 uses a non-persisted
  project-shared secret, while unique device identity and network transport
  confidentiality remain provider responsibilities.
- Harden the first Codex-to-Claude consumer findings: external protected secret
  files for IDE chat processes, safe platform attribution from message origin,
  and message-specific next-action defaults.
- Start AHP+ 1.2 field hardening from the first external Claude-to-Codex field
  report: local-first CLI resolution, observable Git diagnostics, actionable
  enum errors, explicit HEAD acceptance, and separate local/transport readiness.
- Add append-only Continuity Event Capsules with SHA-256 fingerprints, causal
  parent links, local verification, privacy/authority fields, and an explicit
  boundary for future authenticated A2A/MCP relay providers.
- Retain read compatibility with sealed AHP+ 1.1.0 documents and reject unknown
  command options instead of silently ignoring typos.
- Require the complete release gate through npm `prepublishOnly` and document
  the `1.2.0-dev.0` → `next` → consumer/Windows validation → `1.2.0` promotion
  path without automatically updating existing installations.
- Add professional English and Spanish GitHub landing pages, a repository hero
  image, bilingual contribution templates, and clearer product positioning.
- Link the public repository to the maintainer portfolio and expand discovery
  topics for AI governance, developer tooling, Node.js, and npm.

## 1.1.0 — 2026-08-12

- Promote the independently versioned AHP+ protocol and reference CLI to its
  first stable public release.
- Validate a real public-consumer handoff from Codex to Cursor in
  `iris-foundation` with receiver outcome `READY`.
- Add public Spanish guides for installation, daily operations, product
  positioning, commands by host surface, and community feedback.
- Define `latest` as the stable npm channel and `next` as the prerelease
  development channel.
- Distribute the stable release through npm and GitHub with a downloadable
  package artifact and checksum.

## 1.1.0-emancipation.1 — 2026-08-12

- Fetch complete Git history in CI so strict AHP+ ancestry verification has
  sufficient evidence.
- Report a missing base commit in shallow clones as unavailable history rather
  than stale project state.
- Use shell-independent Node.js test discovery for Windows compatibility.
- Normalize repository roots from Git into native absolute paths, including
  Windows long-path identity.
- Upgrade the official checkout and setup-node actions to their current major
  versions.

## 1.1.0-emancipation.0 — 2026-08-12

- Extract AHP+ into an independent protocol and zero-dependency Node.js CLI.
- Scope each installation to one Git repository.
- Introduce `.ahp/` state with read-only legacy `/agent` migration.
- Resolve commands correctly from repository subdirectories.
- Add per-session checkpoints and handoff create, inspect, and receive flows.
- Classify continuity as local-only, push-required, diverged, or remote-ready.
- Add canonical integrity, expected state revisions, schemas, adapters, and conformance tests.
- License the public protocol and CLI under Apache-2.0.
