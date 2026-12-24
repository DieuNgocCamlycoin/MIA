import { defineConfig } from "@playwright/test";
export default defineConfig({
	use: {
		baseURL: "http://localhost:3000",
		launchOptions: {
			executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
		},
	},
	webServer: {
		command: "npm run preview -- --port 3000",
		url: "http://localhost:3000",
		reuseExistingServer: true,
	},
});
