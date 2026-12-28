// Code-level abuse brake. This in-memory limiter is per server isolate only and
// is NOT a durable quota: the atomic budget reservation remains authoritative.
// It fails closed on a missing key or invalid configuration.
export function createRateLimiter({ limit, windowMs, now = Date.now } = {}) {
	if (!Number.isSafeInteger(limit) || limit <= 0) throw Error("rate-limit config");
	if (!Number.isSafeInteger(windowMs) || windowMs <= 0) throw Error("rate-limit config");
	const hits = new Map();
	return {
		check(key) {
			if (typeof key !== "string" || !key) return false;
			const at = now();
			const recent = (hits.get(key) ?? []).filter((t) => at - t < windowMs);
			if (recent.length >= limit) {
				hits.set(key, recent);
				return false;
			}
			recent.push(at);
			hits.set(key, recent);
			if (hits.size > 10000) {
				for (const [k, v] of hits) if (!v.some((t) => at - t < windowMs)) hits.delete(k);
			}
			return true;
		},
	};
}
export const denyRateLimit = { check: () => false };
