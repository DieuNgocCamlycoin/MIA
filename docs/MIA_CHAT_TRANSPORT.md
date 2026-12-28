# Cloud Chat transport preparation
Client transport is implemented and tested independently. Chat shows verified locked status and retains existing local lookup/WebLLM. Transport is intentionally NOT invoked by the composer until live authorization, durable store, isolated account and provider contract are approved. No automatic fallback or retries. Only the current question, language and task are sent; no history or notes. API remains 503. No secret or infrastructure changes. Production untouched.

## Composer integration (2026-12-28, still locked by default)
The composer now calls the transport only when ALL of these hold: the gateway
reports the exact `enabled`/`ready` status, the deployment was built with
`VITE_MIA_CLOUD_CHAT=enabled`, a user is signed in, and the user ticked the
cloud data-processing consent for the current question. Notes and history are
never sent. Cloud answers are marked personal, so they cannot be saved to
browser history or shared as artifacts; saved local threads carry the owner
id and are hidden from other accounts. Stopping only stops waiting: the
server may still process and charge. Errors 401/403/429/503 are shown without
automatic retry. A pilot deployment must point `VITE_SUPABASE_PROJECT_URL` at
its isolated project so production sessions are never sent to the pilot.
