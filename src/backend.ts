// The account backend defaults to the production project. An isolated pilot
// deployment may point VITE_SUPABASE_PROJECT_URL at its own project so pilot
// sessions never mix with production; only https Supabase project URLs pass.
const productionProjectUrl = "https://yihylnovezzfutboqyah.supabase.co";
export function validateProjectUrl(value?: string) {
	const url = value?.trim();
	if (!url) return productionProjectUrl;
	if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url))
		throw new Error("Expected an https Supabase project URL only");
	return url;
}
export const projectUrl = validateProjectUrl(
	import.meta.env?.VITE_SUPABASE_PROJECT_URL,
);
export function validateKey(value?: string) {
	const key = value?.trim();
	if (!key) return undefined;
	if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key))
		throw new Error("Expected a Supabase publishable key only");
	return key;
}
