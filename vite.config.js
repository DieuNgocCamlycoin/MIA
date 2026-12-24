import { validateKey } from "./src/backend.ts";
import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
	validateKey(loadEnv(mode, process.cwd()).VITE_SUPABASE_PUBLISHABLE_KEY);
	return {
		plugins: [tailwindcss()],
	};
});
