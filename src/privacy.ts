export function sensitive(text: string) {
	return /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:sk-|sb_secret_|ghp_|github_pat_)[a-zA-Z0-9_-]{12,}|(?:password|mật khẩu|api[_ -]?key)\s*[:=]\s*\S+/iu.test(
		text,
	);
}
