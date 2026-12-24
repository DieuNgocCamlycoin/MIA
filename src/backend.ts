export const projectUrl = "https://yihylnovezzfutboqyah.supabase.co";
export function validateKey(value?: string) {
	const key = value?.trim();
	if (!key) return undefined;
	if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key))
		throw new Error("Expected a Supabase publishable key only");
	return key;
}
