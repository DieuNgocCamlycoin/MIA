# MIA Intelligence Gateway V1 – isolated foundation
The current HTTP routes are intentionally locked; this is not live chat. No paid calls, keys, or provider activation. The server-only adapter supports the Angel AI contract verified 2026-12-29 (`angel-chat-sse-v1`: POST angel-chat, x-api-key header, {messages} body, SSE delta chunks, model gemini-2.5-flash) plus an OpenAI-compatible independent fallback.

## Secret configuration (names only)
Cloudflare Pages preview environment, separately from production:
- ANGEL_AI_API_KEY (secret entered by Owner into the pilot secret manager; Owner confirmed Angel AI API access 28/12/2026, no P2 gate)
- ANGEL_AI_CONTRACT=angel-chat-sse-v1 (verified 2026-12-29)
- ANGEL_AI_ENDPOINT, ANGEL_AI_MODEL, ANGEL_AI_APPROVED_ORIGIN (optional; defaults are the verified values, anything else is blocked)
- ANGEL_AI_ACCESS_CONFIRMED=true (Owner confirmed API access 28/12/2026; no P2 gate)
- MIA_AI_API_KEY (separate independent provider secret)
- MIA_AI_ENDPOINT, MIA_AI_MODEL, MIA_AI_APPROVED_ORIGIN, MIA_AI_CONTRACT
- MIA_CLOUD_AI_ENABLED=false
- MIA_EMERGENCY_STOP=true

Do not paste secrets into chat, GitHub, frontend, or VITE_ variables. No secret configured in this change. Do not turn switches on yet.

## Next gate before connecting Chat
Angel AI schema/auth verified 2026-12-29; still obtain official Angel AI pricing, revocation and kill-switch semantics. Implement trusted server-side user authentication, approved corpus retrieval (not client-provided system messages), account isolation, explicit data disclosure, atomic quota/cost reservation, provider response validation, usage reconciliation, and an authoritative real-time Owner authorization check. No fallback on revocation or denied quota. Test denied requests, cross-user access, prompt injection, timeout, stop, cost bounds and bilingual grounded responses. Only then wire the Chat client and enable the authorized preview provider. Existing WebLLM and knowledge-only routes remain functional. Gift budget 0 USD; no external tools. Production remains unchanged.
