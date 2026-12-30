import { defineConfig } from "vite";
// Bundles the server pilot (including ?raw master instructions) the way a
// Pages Function bundler would, without copying public assets.
export default defineConfig({
	publicDir: false,
	build: {
		ssr: "server/intelligence/pilot.ts",
		outDir: "node_modules/.cache/mia-server-bundle",
		emptyOutDir: true,
	},
});
