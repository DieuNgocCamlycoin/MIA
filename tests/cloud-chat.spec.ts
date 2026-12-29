import { test, expect } from "@playwright/test";
// Build first with pilot flags (no VITE_MIA_CLOUD on purpose):
// VITE_MIA_CLOUD_CHAT=enabled VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_mock_key_for_offline_test npm run build
const ready = { cloud: "enabled", angel: "enabled", reason: "ready" };
const locked = { cloud: "locked", angel: "locked", reason: "activation_pending" };

test("ready gateway without sign-in shows login prompt and does not fall back to lookup", async ({ page }) => {
	let posts = 0;
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: ready }));
	await page.route("**/api/intelligence/chat", (r) => { posts++; return r.fulfill({ json: {} }); });
	await page.goto("/chat/");
	await expect(page.locator(".miaGatewayStatus")).toContainText("AI Cloud Angel đã sẵn sàng");
	await expect(page.getByRole("link", { name: "Đăng nhập để trò chuyện với MIA" })).toBeVisible();
	await page.getByLabel("Tin nhắn").fill("Chào MIA nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.getByRole("status").first()).toContainText("đăng nhập");
	await expect(page.locator(".exchange")).toHaveCount(0);
	expect(posts).toBe(0);
});

test("ready gateway with sign-in and consent sends to cloud", async ({ page }) => {
	let posts = 0;
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: ready }));
	await page.route("**/api/intelligence/chat", (r) => {
		posts++;
		return r.fulfill({ json: { answer: "Chào bé Ngọc, MIA đây!", references: [], requestId: "123e4567-e89b-42d3-a456-426614174000" } });
	});
	await page.addInitScript(() => {
		const session = {
			access_token: "mock-access-token-for-offline-test-123456",
			refresh_token: "mock-refresh-token",
			token_type: "bearer",
			expires_in: 3600,
			expires_at: Math.floor(Date.now() / 1000) + 3600,
			user: { id: "66de6ded-fdd4-43bd-8ec6-36a9c175a49d", aud: "authenticated", role: "authenticated", email: "pilot@example.com" },
		};
		localStorage.setItem("sb-yihylnovezzfutboqyah-auth-token", JSON.stringify(session));
	});
	await page.goto("/chat/");
	await expect(page.locator(".miaGatewayStatus")).toContainText("AI Cloud Angel đã sẵn sàng");
	await page.getByLabel("Tin nhắn").fill("Chào MIA nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.getByRole("status").first()).toContainText("tick ô đồng ý");
	expect(posts).toBe(0);
	await page.getByRole("checkbox").check();
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("Chào bé Ngọc, MIA đây!");
	expect(posts).toBe(1);
});

test("locked gateway still uses knowledge lookup", async ({ page }) => {
	let posts = 0;
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: locked }));
	await page.route("**/api/intelligence/chat", (r) => { posts++; return r.fulfill({ status: 503, json: { error: "activation_pending" } }); });
	await page.goto("/chat/");
	await expect(page.locator(".miaGatewayStatus")).toContainText("chờ mở pilot");
	await page.getByLabel("Tin nhắn").fill("MIA là ai?");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toHaveCount(1);
	expect(posts).toBe(0);
});

test("public anonymous experience: consent then cloud answer without sign-in", async ({ page }) => {
	let posts = 0;
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: { ...ready, experience: "public", requiresLogin: false } }));
	await page.route("**/api/intelligence/chat", (r) => {
		posts++;
		const body = r.request().postDataJSON();
		expect(body.consent).toBe(true);
		expect(r.request().headers()["authorization"]).toBeUndefined();
		return r.fulfill({ json: { answer: "Chào bạn, MIA đây!", references: [], requestId: "123e4567-e89b-42d3-a456-426614174000" } });
	});
	await page.goto("/chat/");
	await expect(page.getByRole("link", { name: "Đăng nhập để trò chuyện với MIA" })).toHaveCount(0);
	await page.getByLabel("Tin nhắn").fill("Chào MIA nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.getByRole("status").first()).toContainText("tick ô đồng ý");
	expect(posts).toBe(0);
	await page.getByRole("checkbox").check();
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("Chào bạn, MIA đây!");
	expect(posts).toBe(1);
});
