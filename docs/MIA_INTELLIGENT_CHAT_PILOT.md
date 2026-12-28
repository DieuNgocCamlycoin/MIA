# MIA intelligent chat pilot – activation gate
Internal composition: server/intelligence/pilot.ts. It accepts server-owned dependencies only. The public endpoint remains HTTP 503 activation_pending.
No live provider calls or secrets are needed for unit tests.

Before activation:
1. Verify isolated Auth project and pilot account.
2. Implement a durable atomic reservation store with concurrency and replay tests, global/day/month caps and usage reconciliation.
3. Verify provider billing bounds and official API schema. ANGEL AI requires Owner-approved P2, agent-specific credentials, and authoritative permission/revocation checks. No provider fallback on denial.
4. Verify Cloudflare deployment packaging and trusted ASSETS retrieval, including approved master prompt bundling. Test real indexed documents and bilingual answers.
5. Wire HTTP handler and Chat UI only after these gates; use explicit consent for cloud processing and never transmit private notes or previous conversations in this pilot.
6. Keep production unchanged, Gift Budget zero, all live switches OFF until authorized. Secrets go directly into the isolated environment's secret manager, not chat or GitHub.
Mock tests do not certify live inference, factual citation entailment or actual billing.
