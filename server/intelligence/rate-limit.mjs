// Code-level abuse brake. This in-memory limiter is per server isolate only and
// is NOT a durable quota: the atomic budget reservation remains authoritative.
// It fails closed on a missing key or invalid configuration.
export function createRateLimiter({ limit, windowMs, now = Date.now } = {}) {
	if (!Number.isSafeInteger(limit) || limit <= 0) throw Error("rate-limit config");
	if (!Number.isSafeInteger(windowMs) || windowMs <= 0) throw Error("rate-limit config");
	const hits = new Map();
	const checkDetailed = (key) => {
		if (typeof key !== "string" || !key) return { ok: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
		const at = now();
		const recent = (hits.get(key) ?? []).filter((t) => at - t < windowMs);
		if (recent.length >= limit) {
			hits.set(key, recent);
			return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - at) / 1000)) };
		}
		recent.push(at);
		hits.set(key, recent);
		if (hits.size > 10000) {
			for (const [k, v] of hits) if (!v.some((t) => at - t < windowMs)) hits.delete(k);
		}
		return { ok: true, retryAfterSeconds: 0 };
	};
	return { check: (key) => checkDetailed(key).ok, checkDetailed };
}
export const denyRateLimit = { check: () => false, checkDetailed: () => ({ ok: false, retryAfterSeconds: 600 }) };
