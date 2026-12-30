# MIA intelligent chat pilot – activation gate
Internal composition: server/intelligence/pilot.ts. It accepts server-owned dependencies only. The public endpoint remains HTTP 503 activation_pending.
No live provider calls or secrets are needed for unit tests.

Before activation:
1. Verify isolated Auth project and pilot account.
2. Implement a durable atomic reservation store with concurrency and replay tests, global/day/month caps and usage reconciliation.
3. Verify provider billing bounds and official API schema. ANGEL AI requires verified official contract docs, Owner-entered credentials, and authoritative permission/revocation checks. Owner confirmed API access 28/12/2026; no P2 gate. No provider fallback on denial.
4. Verify Cloudflare deployment packaging and trusted ASSETS retrieval, including approved master prompt bundling. Test real indexed documents and bilingual answers.
5. Wire HTTP handler and Chat UI only after these gates; use explicit consent for cloud processing and never transmit private notes or previous conversations in this pilot.
6. Keep production unchanged, Gift Budget zero, all live switches OFF until authorized. Secrets go directly into the isolated environment's secret manager, not chat or GitHub.
Mock tests do not certify live inference, factual citation entailment or actual billing.

## Package A+B continuation (2026-12-28, local branch, not deployed)
- Server modules are typechecked (`tsconfig.server.json`, included in `npm run typecheck`).
- `npm run check:server-bundle` bundles the pilot with Vite SSR (including the
  approved master instructions via `?raw`) and runs a mock-inference smoke test
  against the built knowledge assets. This verifies bundling locally; it does
  not verify Cloudflare Pages Functions `ASSETS` behavior online.
- Budget store contract (`server/intelligence/budget-store.mjs`) defaults to
  denial. The SQL adapter requires a server-only role on an isolated pilot
  database; `mark_uncertain`/`reconcile` SQL functions keep unknown cost
  committed and report overage. No online database is provisioned.
- Permission checker (`permission.mjs`) fails closed without an authoritative
  revocation lookup. Rate limiter (`rate-limit.mjs`) is a per-isolate brake,
  not a durable quota.
- Public endpoints remain locked: status reports `locked`, chat returns
  HTTP 503 `activation_pending`, both with a correlation `X-Request-Id`.

## Package C continuation (2026-12-28, local branch, not deployed)
- Activation readiness validator (`server/intelligence/activation.mjs`) is
  fail-closed: switches, provider contract/access, secret hygiene, isolated
  auth, declared budget caps (hard 5 USD/month pilot ceiling), verified
  pricing bound, and attested revocation/budget/assets wiring must all PASS
  before `runPilotChat` proceeds. Runtime pricing must stay inside the
  declared bound.
- `npm run check:activation-readiness` reports every gate locally without
  secrets or network; the honest current state is locked/NOT READY.
- Runbook, rollback/Emergency Stop and evidence inventory:
  `docs/MIA_ACTIVATION_READINESS.md`. Consolidated Owner approval checklist
  (Vietnamese): `docs/MIA_ACTIVATION_APPROVAL_CHECKLIST.vi.md`.
- Public endpoints remain locked; no provider, secret, budget, or pilot
  database has been activated.
