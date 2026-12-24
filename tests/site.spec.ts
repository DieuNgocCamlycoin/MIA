import { test, expect } from "@playwright/test";
for (const width of [1440, 1280, 1101, 1024, 820, 390, 320])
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
		await expect(page.locator(".copy h1")).toHaveCSS(
			"-webkit-text-stroke-width",
			"0px",
		);
		if (width > 1100) {
			const layout = await page
				.locator(".bar")
				.evaluate((el) =>
					Array.from(el.children).map((c) => c.getBoundingClientRect()),
				);
			expect(layout[0].right).toBeLessThanOrEqual(layout[1].left);
			expect(layout[1].right).toBeLessThanOrEqual(layout[2].left);
		}
		if (width === 1440 || width === 390) {
			const footer = page.locator("footer");
			await footer.scrollIntoViewIfNeeded();
			await footer
				.locator("img")
				.evaluate((im: HTMLImageElement) => im.decode());
			await footer.screenshot({ path: "test-results/footer" + width + ".png" });
		}
		await page.getByLabel("Ngôn ngữ").click();
		await page.getByText("English").click();
		await expect(page.locator("html")).toHaveAttribute("lang", "en");
		if (width <= 1100) await page.getByLabel("Menu").click();
		await page.getByText("Principles", { exact: true }).first().click();
		await expect(page.locator("li")).toHaveCount(8);
		await page.getByText("Explore MIA", { exact: true }).click();
		await page.locator(".actions .primary").click();
		await expect(page.locator("article h3")).toHaveText("Coming soon");
		expect(errors).toEqual([]);
	});
test("Account form stays closed until configured", async ({ page }) => {
	await page.goto("/login/");
	await expect(
		page.getByRole("heading", { name: "Tài khoản MIA" }),
	).toBeVisible();
	if (
		await page.getByText("Tính năng tài khoản hiện chưa khả dụng.").isVisible()
	) {
		await expect(page.locator("input")).toHaveCount(0);
	} else {
		await expect(page.locator("input[type=email]")).toBeVisible();
		await page.getByRole("button", { name: "Tạo tài khoản" }).click();
		await expect(page.locator("input[type=password]")).toHaveAttribute(
			"minlength",
			"10",
		);
	}
});
