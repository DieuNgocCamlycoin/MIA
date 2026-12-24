import { loadEnv } from "vite";
import { projectUrl, validateKey } from "./src/backend.ts";
const apikey = validateKey(
	loadEnv("production", process.cwd()).VITE_SUPABASE_PUBLISHABLE_KEY,
);
if (!apikey) throw new Error("Missing VITE_SUPABASE_PUBLISHABLE_KEY");
const response = await fetch(projectUrl + "/auth/v1/settings", {
	headers: { apikey },
	signal: AbortSignal.timeout(12000),
});
if (!response.ok)
	throw new Error("Auth settings returned HTTP " + response.status);
const settings = await response.json();
if (!settings.external?.email)
	throw new Error("Email authentication is disabled");
console.log(
	"Supabase Auth connected. Signup enabled:",
	!settings.disable_signup,
);
