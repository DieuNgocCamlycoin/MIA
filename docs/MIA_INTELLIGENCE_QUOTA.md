# MIA Intelligence quota gate – implementation requirements
The pure quota module calculates integer micro-USD reservations from configured token upper bounds and verified prices. It is NOT a live quota service. Zero or missing budget denies. The HTTP inference endpoint remains locked.

## Durable reservation requirements
- Use an isolated transactional database or serialized durable coordinator; do not use process memory, eventual-consistency KV or client counters for hard caps.
- Reserve against both global and per-agent/user day/month caps atomically before every upstream request. Use server UTC time and a unique server-issued attempt ID. Reject replay; concurrent requests must not overspend.
- Compute a conservative upper bound covering the selected provider's actual billing units, input, output, reasoning and any additional billable work. If not known, deny. The current calculation covers input/output token pricing only.
- Reconcile using verified usage or billing evidence; never equate missing usage with zero cost. Keep uncertain charges reserved, including timeouts. Audit reservations and final costs separately.
- Enforce live Owner authorization, revocation and emergency stop independently of budget. Do not fall back to another provider when denied.
- Before unlocking, run concurrency, idempotency, UTC boundary, quota exhaustion, provider timeout, accounting reconciliation and revocation integration tests in an isolated environment.
- No budget or provider has been configured. No actual inference is enabled. Gift Budget remains zero.
