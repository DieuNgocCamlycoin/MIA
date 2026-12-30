# MIA Cloud AI — activation readiness (Package C, no secrets)

Status: **locked**. The public endpoint still returns HTTP 503
`activation_pending`, status still reports `locked`, Gift Budget is still
0 USD, and no provider, API key, budget, or pilot database has been
activated. This document and the validator below prepare activation; they do
not perform it.

## What Package C added

- `server/intelligence/activation.mjs` — pure, fail-closed readiness
  validator. Every gate is `PASS`, `MISSING` (not configured yet), or
  `BLOCKED` (present but dangerous, ambiguous, engaged, or over a hard
  bound). `ready` requires all gates `PASS`. Secret values are never copied
  into a report; only variable names and reason codes appear.
- `server/intelligence/readiness-check.mjs` — local report, no secret and no
  network required:
  - `npm run check:activation-readiness` (report, exit 0)
  - `npm run check:activation-readiness -- --json`
  - `npm run check:activation-readiness -- --require-ready` (exit 1 unless
    every gate passes; for a future deployment pipeline)
- `runPilotChat` now refuses to run unless `assertActivationReady` passes,
  before authentication, reservation, or any model call. Runtime pricing
  must also stay inside the verified bound declared in configuration.
- Hard pilot ceiling in code: global monthly cap may not exceed
  5,000,000 micro-USD (5 USD). Raising it requires a new Owner approval and
  a code change, not just a variable edit.

## Gate inventory — evidence classification (28/12/2026)

| Area | State | Evidence / gap |
| --- | --- | --- |
| Public endpoint locked | Proven | `functions/api/intelligence/{chat,status}.js` return 503/`locked`; readiness script re-checks the code; browser tests prove 0 POST while locked |
| Composer consent + account isolation | Proven (local) | Package A+B browser tests 11/11; cloud answers personal, threads owner-scoped |
| Server bundling incl. master instructions | Proven (local) | `npm run check:server-bundle` mock smoke; Pages Functions `ASSETS` online **not** verified |
| Budget reservation logic | Preview counter + SQL candidate | In-memory Preview counter (resets on isolate restart, not shared across isolates) plus Angel key spend limit as hard backstop; durable SQL candidate kept for multi-user expansion |
| Reconciliation / uncertain handling | Code + PGlite only | State machine and SQL keep unknown cost committed; no real billing evidence source yet |
| Permission / revocation | Code only, denies by default | No authoritative Owner revocation lookup integrated |
| Rate limiting | Code only | Per-isolate brake, explicitly not a durable quota |
| ANGEL AI contract | **Verified 2026-12-29** | `angel-chat-sse-v1`: POST angel-chat, x-api-key, {messages}, SSE deltas, model gemini-2.5-flash, usage, [DONE]; one real probe HTTP 200 (prompt 8512, completion 87); adapter pinned, mock-tested; Angel pricing still unverified |
| Provider + pricing bound | **Free tier declared** | Angel AI free 1,000 turns/day per Owner report 2026-12-29 (no official price list in hand); pilot brake 100 turns/day; reservation bound includes ~8,512-token Angel base prompt; money caps 1 USD/day, 5 USD/month stay as backstop |
| Pilot environment | **Preview-simple** | Owner decision 2026-12-29: no new Supabase project; one allowlisted account, existing Auth identity-only, no pilot writes to production DB; durable DB required before multi-user expansion |
| Secret manager | **Missing** | Angel key not yet entered into the Preview environment secret; names only in docs |
| Emergency Stop | Code switch only | `MIA_EMERGENCY_STOP` honored fail-closed; no operational drill performed |
| Retrieval quality | **Missing** | Lexical retrieval unmeasured on real Preview questions |
| Owner authorization to activate | **Decision needed** | See the Vietnamese approval checklist |

## Configuration contract (names only, never values in Git/chat)

Switches must be exactly `true`/`false`; anything else is `BLOCKED`.

- `MIA_CLOUD_AI_ENABLED`, `MIA_EMERGENCY_STOP`, `MIA_SELECTED_PROVIDER`
  (`angel` or `independent`; no fallback between them)
- Provider: `<ANGEL_AI|MIA_AI>_CONTRACT` (`openai-compatible-v1` only after
  verification), `_ENDPOINT`, `_APPROVED_ORIGIN`, `_MODEL`, `_API_KEY`
  (secret manager only). ANGEL AI also needs `ANGEL_AI_ACCESS_CONFIRMED=true`
  (Owner confirmed API access 28/12/2026; no P2 gate) and an official/verified origin.
- Isolated auth: `MIA_AUTH_PROJECT_URL`, `MIA_AUTH_PUBLISHABLE_KEY`,
  `MIA_PILOT_USER_ID` (exactly one pilot account; production rejected).
- Declared caps, integer micro-USD: `MIA_PILOT_GLOBAL_DAILY_MICROS`,
  `MIA_PILOT_GLOBAL_MONTHLY_MICROS` (≤ 5 USD ceiling),
  `MIA_PILOT_USER_DAILY_MICROS`, `MIA_PILOT_USER_MONTHLY_MICROS`.
  Zero, negative, `unlimited`, or inconsistent caps are refused. The durable
  store must be provisioned with exactly these caps.
- Verified pricing bound: `MIA_PRICING_INPUT_MICROS_PER_MILLION`,
  `MIA_PRICING_OUTPUT_MICROS_PER_MILLION`, `MIA_PRICING_MAX_INPUT_TOKENS`,
  `MIA_PRICING_SOURCE`, `MIA_PRICING_VERIFIED_AT` (`YYYY-MM-DD`). The
  worst-case single reservation (max input + 512 output tokens) must fit
  inside the global daily cap.
- Nothing secret-shaped may use a `VITE_` name (browser bundle). Unknown
  `MIA_*`/`ANGEL_AI_*` variables are refused so typos cannot silently
  disable a gate.

Runtime attestations (server-side only, set by the operator who verified
the evidence; a flag is a recorded claim, not proof): `secretManager`,
`authPilotVerified`, `revocationAuthoritative`, `budgetStoreDurable`,
`budgetCapsProvisioned`, `concurrencyTested`, `reconciliationEvidence`,
`assetsVerifiedOnline`, `retrievalQualityMeasured`, `emergencyStopDrill`.

## Activation runbook (controlled pilot, after Owner approval)

1. Owner approves the consolidated checklist
   (`docs/MIA_ACTIVATION_APPROVAL_CHECKLIST.vi.md`) in one decision.
2. Provision an isolated Supabase pilot project (never production): Auth
   with one pilot account; apply `server/intelligence/sql/pilot-budget.sql`;
   create a dedicated server-only database role with least privilege;
   provision budget rows exactly matching the declared caps, still disabled.
3. Run multi-session concurrency, replay, UTC-boundary, exhaustion and
   revocation tests against the pilot database; record evidence.
4. Verify the provider contract and pricing bound from official sources
   (ANGEL AI: schema, scopes, pricing, revocation/kill-switch semantics). Record
   source and date in the pricing variables.
5. Put the provider secret directly into the isolated environment's secret
   manager. Never into chat, GitHub, frontend, or `VITE_` variables.
6. Wire server dependencies (revocation lookup, SQL budget store, price
   bound, ASSETS) in the pilot deployment only; set attestations only where
   evidence exists; run `npm run check:activation-readiness -- --require-ready`
   against that environment.
7. Verify Pages Functions `ASSETS` retrieval and measure retrieval quality
   on real bilingual questions in the pilot Preview.
8. Emergency Stop drill: set `MIA_EMERGENCY_STOP=true`, confirm requests
   fail closed with no reservation and no model call, then restore.
9. Only then flip `MIA_CLOUD_AI_ENABLED=true` in the pilot environment,
   enable budget rows, and run the controlled pilot with the single pilot
   account. Production stays locked and unchanged.
10. Reconcile every reservation against provider billing evidence; unknown
    cost stays committed as `uncertain`, never treated as zero. Any overage
    blocks new reservations until the Owner reviews it.

## Emergency Stop and rollback

- **Stop now:** set `MIA_EMERGENCY_STOP=true` in the pilot environment.
  The pilot refuses before authentication/reservation/model; in-flight
  reservations stay committed and must be reconciled, not released.
- **Full rollback:** set `MIA_CLOUD_AI_ENABLED=false`, disable budget rows,
  revoke/rotate the provider secret in the secret manager, and redeploy the
  locked endpoint build. The public endpoint build in this repo is already
  the locked state, so rollback never depends on new code.
- **Never** fall back to another provider on denial, revocation, or quota
  exhaustion, and never move pilot secrets or sessions into production.

## Honest limits

Mock tests and attestations do not certify live inference, factual citation
entailment, real billing, or online `ASSETS` behavior. Until the runbook is
executed with evidence, MIA Cloud AI remains locked and the Gift Budget
remains 0 USD.
