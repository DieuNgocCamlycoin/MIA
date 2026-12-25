import { test, expect } from "@playwright/test";
test("isolated editor and personal notes", async ({ page }) => {
	test.setTimeout(90000);
	const id = "11111111-1111-4111-8111-111111111111";
	await page.addInitScript(
		(id) =>
			localStorage.setItem(
				"sb-yihylnovezzfutboqyah-auth-token",
				JSON.stringify({
					user: { id },
					access_token: "test",
					refresh_token: "mock",
					expires_at: Math.floor(Date.now() / 1000) + 3600,
				}),
			),
		id,
	);
	let note = "",
		writes = 0;
	await page.route(
		"https://yihylnovezzfutboqyah.supabase.co/**",
		async (route) => {
			const req = route.request(),
				path = new URL(req.url()).pathname;
			if (path.endsWith("mia_admins"))
				return route.fulfill({ json: [{ user_id: id }] });
			if (path.endsWith("mia_memory")) {
				if (req.method() !== "GET") {
					writes++;
					note = req.method() === "DELETE" ? "" : req.postDataJSON().note;
					return route.fulfill({ status: 204 });
				}
				return route.fulfill({ json: note ? [{ id, note }] : [] });
			}
			if (path.endsWith("mia_revisions") || path.endsWith("mia_publications"))
				return route.fulfill({ json: [] });
			return route.abort();
		},
	);
	await page.goto("/admin/");
	const input = page.locator("input[type=file]");
	for (const ext of ["md", "txt"]) {
		await input.setInputFiles({
			name: "test." + ext,
			mimeType: "text/plain",
			buffer: Buffer.from("MIA" + ext),
		});
		await expect(page.locator("textarea")).toHaveValue("MIA" + ext);
	}
	if (process.env.MIA_SAMPLE_DIR)
		for (const [ext, txt] of [
			["docx", "MiaDocx"],
			["pdf", "MiaPdf"],
		]) {
			await input.setInputFiles(process.env.MIA_SAMPLE_DIR + "/mia." + ext);
			await expect(page.locator("textarea")).toHaveValue(new RegExp(txt), {
				timeout: 15000,
			});
		}
	await page.goto("/memory/");
	await expect(page.locator(".desk")).toBeVisible();
	expect(writes).toBe(0);
	for (const [name, value] of [
		["Đồng ý lưu ghi nhớ mới", "First"],
		["Sửa", "Second"],
		["Xóa", ""],
	]) {
		page.once("dialog", (dialog) => dialog.accept(value));
		await page.getByRole("button", { name, exact: true }).click();
		await expect.poll(() => note).toBe(value);
		if (value)
			await expect(page.locator(".desk .reference")).toContainText(value);
	}
	expect(writes).toBe(3);
});
