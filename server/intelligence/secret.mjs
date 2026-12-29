// Normalize a dashboard-pasted API key before it becomes a header value.
//
// Live failure 2026-12-30: the Preview secret was re-pasted by hand and
// every chat failed in <1s with upstream_network_fetch, while the same
// Angel AI key worked from Muse. A stray newline/quote/space inside a
// header value makes Workers fetch throw a TypeError before any network
// I/O, which is indistinguishable from a network failure unless the key
// is cleaned and validated first. Keys never legitimately contain
// whitespace or wrapping quotes, so stripping them is safe; anything
// still not header-safe fails closed with its own reason code. The key
// value itself never appears in errors or return values beyond the
// cleaned key handed to the header.
export function normalizeApiKey(raw) {
	if (typeof raw !== "string") return null;
	let key = raw.replace(/[\uFEFF\u200B-\u200D\u2060]/g, "");
	// Strip a copied "x-api-key:" / "Authorization: Bearer" prefix and
	// wrapping quotes, possibly nested ("'key'" from a copied example).
	for (let i = 0; i < 4; i++) {
		const before = key;
		key = key.trim();
		key = key.replace(/^x-api-key\s*:\s*/i, "");
		key = key.replace(/^authorization\s*:\s*bearer\s+/i, "");
		key = key.replace(/^bearer\s+/i, "");
		if (key.length >= 2) {
			const first = key[0];
			const last = key[key.length - 1];
			if ((first === '"' && last === '"') || (first === "'" && last === "'") || (first === "`" && last === "`"))
				key = key.slice(1, -1);
		}
		if (key === before) break;
	}
	// Remove every remaining whitespace character (spaces, tabs, CR/LF
	// from a line-wrapped paste): header values cannot contain them and
	// no real API key does.
	key = key.replace(/\s+/g, "");
	if (!key) return null;
	return key;
}

// Header-safe: printable ASCII with no spaces or control characters,
// sane length. Anything else (non-ASCII paste, leftover punctuation
// from a copied sentence) is a format problem, not a network problem.
export function isHeaderSafeKey(key) {
	return (
		typeof key === "string" &&
		key.length >= 8 &&
		key.length <= 512 &&
		/^[\x21-\x7e]+$/.test(key)
	);
}

export function requireApiKey(raw, { missing = "unconfigured", format = "upstream_key_format" } = {}) {
	if (raw === undefined || raw === null || raw === "") throw new Error(missing);
	const key = normalizeApiKey(raw);
	if (!key) throw new Error(missing);
	if (!isHeaderSafeKey(key)) throw new Error(format);
	return key;
}

// Map a fetch TypeError to a fixed, safe diagnostic slug. Only keyword
// classes are surfaced; the raw message (which could echo a header
// value) never leaves this module.
export function safeFetchReason(error) {
	const message = String(error?.message ?? "").toLowerCase();
	if (/header|invalid character|not a valid/.test(message))
		return "upstream_key_format";
	if (/subrequest|too many/.test(message)) return "upstream_network_subrequest";
	if (/dns|name not resolved|getaddrinfo|enotfound/.test(message))
		return "upstream_network_dns";
	if (/certificate|tls|ssl/.test(message)) return "upstream_network_tls";
	if (/connect|econn|socket|reset|refused/.test(message))
		return "upstream_network_connect";
	return "upstream_network_fetch";
}
