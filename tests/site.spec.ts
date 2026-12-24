import { test, expect } from "@playwright/test";
for (const width of [1440, 1024, 820, 390, 320])
	test("MIA " + width, async ({ page }) => {
		const errors: string[] = [];
		page.on("pageerror", (e) => errors.push(e.message));
		page.on("console", (e) => {
			if (e.type() === "error") errors.push(e.text());
		});
		await page.setViewportSize({ width, height: 900 });
		await page.goto("/");
		await page.evaluate(() => document.fonts.ready);
		await page.screenshot({ path: "test-results/" + width + ".png" });
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBe(width);
		await page.getByLabel("Ngôn ngữ").click();
		await page.getByText("English").click();
		await expect(page.locator("html")).toHaveAttribute("lang", "en");
		if (width <= 1020) await page.getByLabel("Menu").click();
		await page.getByText("Principles", { exact: true }).first().click();
		await expect(page.locator("li")).toHaveCount(8);
		await page.getByText("Explore MIA", { exact: true }).click();
		await page.locator(".actions .primary").click();
		await expect(page.locator("article h3")).toHaveText("Coming soon");
		expect(errors).toEqual([]);
	});
