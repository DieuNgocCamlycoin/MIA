import { defineConfig } from "@playwright/test";
export default defineConfig({
	use: {
		baseURL: "http://localhost:4177",
		launchOptions: {
			executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
		},
	},
	webServer: {
		command: "npm run preview -- --port 4177 --strictPort --bypass-lock",
		url: "http://localhost:4177",
		reuseExistingServer: false,
	},
});
