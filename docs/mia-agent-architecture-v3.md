# MIA Agent Workspace — V3 architecture direction
Approved direction by Angel Diệu Ngọc. This is an implementation proposal, not a replacement for Master Plan V2 or Constitution.

## Architecture
One MIA Central, shared governance, specialized capabilities (Research, Writer, Planner, Designer, Music, Cinema, Teacher, Connect, Reviewer). Initially capabilities, not autonomous agents. Register only capabilities actually connected. No fictitious activity or progress.
User workspace: Chat, Tasks, Projects, Wisdom, Memory, Studio, Academy, Daily Love, Integrations, Settings.
Admin: Intelligence Engine, model registry, tool permissions, cost limits, audit and evaluation.
Preserve existing official logo, pearl white, metallic gold typography and controls; do not overwrite Codex's local Workspace or privacy fixes.

## Current branch
A bilingual task-brief planner at /tasks/ and /en/tasks/. User enters goal, type and deliverable; a deterministic draft is shown, can be copied manually into existing Chat. No persistence, server runtime, external execution or background jobs. The right panel is a capability map, not a live status monitor.

## Next release gates
1. Reconcile with Codex local work (including three P2 regressions); do not overwrite local changes. Compare with existing Workspace and combine overlapping routes.
2. Run Node 24 npm ci, typecheck, lint, unit tests, build, browser desktop/mobile and bilingual Task Center tests. Verify copy and error handling, keyboard access, no horizontal overflow, no changes to auth/privacy.
3. Task runtime design: authenticated owner, tasks/steps/artifacts/events/approvals, RLS isolation, cancellation, idempotency, bounded retries, permission checks server-side. No database migration until reviewed.
4. Intelligence: server-side provider adapter, evaluate models against representative tasks, budget limits, no secrets in browser. Use local model only within tested capabilities.
5. Wisdom/Memory: source verification, consent version and revocation, no cross-user access. Preserve approved source documents.
6. Creative Studio: real text artifacts first; media only when provider integration works. External actions require explicit scoped permissions and receipts.
7. Integration and governance: tool allowlist, audit without sensitive payloads, evaluation and rollback. Preview and owner approval before production.

## Definition of done
Task completion requires actual artifact and verification evidence; no automatic claim of success. Progress reflects real state transitions only. A draft is not a completed task. No independent agents are running in this branch.
