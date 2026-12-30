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
	await expect(page.locator(".miaCloudNotice, .miaLeanStatus")).toHaveCount(0);
	await expect(page.getByRole("link", { name: "Đăng nhập để trò chuyện với MIA" })).toBeVisible();
	await page.getByLabel("Tin nhắn").fill("Chào MIA nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.getByRole("status").first()).toContainText("đăng nhập");
	await expect(page.locator(".exchange")).toHaveCount(0);
	expect(posts).toBe(0);
});

test("ready gateway with sign-in sends to cloud without a consent checkbox", async ({ page }) => {
	let posts = 0;
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: ready }));
	await page.route("**/api/intelligence/chat", (r) => {
		posts++;
		expect(r.request().postDataJSON().consent).toBe(true);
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
	await expect(page.locator(".miaCloudNotice, .miaLeanStatus")).toHaveCount(0);
	await expect(page.getByRole("checkbox")).toHaveCount(0);
	await expect(page.locator(".miaCloudNotice, .miaLeanStatus")).toHaveCount(0);
	await page.getByLabel("Tin nhắn").fill("Chào MIA nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("Chào bé Ngọc, MIA đây!");
	expect(posts).toBe(1);
});

test("locked gateway does not fall back to lookup passages in ordinary chat", async ({ page }) => {
	let posts = 0;
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: locked }));
	await page.route("**/api/intelligence/chat", (r) => { posts++; return r.fulfill({ status: 503, json: { error: "activation_pending" } }); });
	await page.goto("/chat/");
	await expect(page.locator(".miaCloudNotice, .miaLeanStatus")).toHaveCount(0);
	await page.getByLabel("Tin nhắn").fill("Hôm nay mình nên học gì?");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("chưa trò chuyện trực tiếp được");
	await expect(page.locator(".exchange")).not.toContainText("Các đoạn liên quan");
	await expect(page.locator(".referenceCompact")).toHaveCount(0);
	expect(posts).toBe(0);
});

test("public anonymous experience: send directly without sign-in or consent checkbox", async ({ page }) => {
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
	await expect(page.getByRole("checkbox")).toHaveCount(0);
	await expect(page.locator(".miaCloudNotice, .miaLeanStatus")).toHaveCount(0);
	await page.getByLabel("Tin nhắn").fill("Chào MIA nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("Chào bạn, MIA đây!");
	expect(posts).toBe(1);
});

test("sources stay hidden in ordinary chat and appear only on request", async ({ page }) => {
	const excerpt = "Đoạn trích rất dài ".repeat(30);
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: { ...ready, experience: "public", requiresLogin: false } }));
	await page.route("**/api/intelligence/chat", (r) => r.fulfill({
		json: {
			answer: "Chào bé Ngọc, MIA đây!",
			references: [{
				title: "Hiến pháp FUN AI Agent",
				excerpt,
				lang: "vi",
				url: "/knowledge/" + "a".repeat(64) + "/#p12",
			}],
			requestId: "123e4567-e89b-42d3-a456-426614174000",
		},
	}));
	await page.goto("/chat/");
	await page.getByLabel("Tin nhắn").fill("xin chào bé iu");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("Chào bé Ngọc, MIA đây!");
	await expect(page.locator(".referenceCompact")).toHaveCount(0);
	await expect(page.locator(".miaAnswer")).not.toContainText("Nguồn tham khảo");
	await page.getByLabel("Tin nhắn").fill("Cho mình nguồn của câu đó nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	const reference = page.locator(".referenceCompact");
	await expect(reference).toHaveCount(1);
	await expect(reference).toBeVisible();
	await expect(reference).not.toHaveAttribute("open", "");
	await expect(reference.locator(":scope > summary")).toHaveText("Nguồn tham khảo · 1");
	await expect(reference.locator("blockquote")).toBeHidden();
	await reference.locator(":scope > summary").click();
	await expect(reference).toHaveAttribute("open", "");
	await expect(reference.locator("blockquote")).toBeVisible();
});

test("multi-turn chat sends history, renders markdown and follow-ups", async ({ page }) => {
	const bodies: Record<string, unknown>[] = [];
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: { ...ready, experience: "public", requiresLogin: false } }));
	await page.route("**/api/intelligence/chat", (r) => {
		bodies.push(r.request().postDataJSON());
		return r.fulfill({ json: { answer: "**Chào bé Ngọc**\n\n- MIA nhớ ngữ cảnh\n- MIA trả lời đẹp", references: [], requestId: "123e4567-e89b-42d3-a456-426614174000" } });
	});
	await page.goto("/chat/");
	await page.getByLabel("Tin nhắn").fill("Dạy mình chào bằng tiếng Anh");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".miaAnswer strong")).toContainText("Chào bé Ngọc");
	await expect(page.locator(".miaAnswer li")).toHaveCount(2);
	await page.getByLabel("Tin nhắn").fill("Vậy mình học tiếp nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toHaveCount(2);
	expect(bodies[1].history).toEqual([
		{ q: "Dạy mình chào bằng tiếng Anh", a: "**Chào bé Ngọc**\n\n- MIA nhớ ngữ cảnh\n- MIA trả lời đẹp" },
	]);
	await page.getByRole("button", { name: "Cho mình một ví dụ thực tế" }).click();
	await expect(page.locator(".exchange")).toHaveCount(3);
	expect(bodies[2].question).toBe("Cho mình một ví dụ thực tế");
});

test("queue: send 3 more messages while MIA is thinking, none lost", async ({ page }) => {
	const bodies: Record<string, unknown>[] = [];
	let release!: () => void;
	const gate = new Promise<void>((resolve) => { release = resolve; });
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: { ...ready, experience: "public", requiresLogin: false } }));
	await page.route("**/api/intelligence/chat", async (r) => {
		bodies.push(r.request().postDataJSON());
		if (bodies.length === 1) await gate;
		return r.fulfill({ json: { answer: "MIA trả lời " + bodies.length, references: [], requestId: "123e4567-e89b-42d3-a456-426614174000" } });
	});
	await page.goto("/chat/");
	await page.getByLabel("Tin nhắn").fill("Câu đầu tiên");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	for (const text of ["Tin chờ một", "Tin chờ hai", "Tin chờ ba"]) {
		await page.getByLabel("Tin nhắn").fill(text);
		await page.getByRole("button", { name: "Gửi", exact: true }).click();
	}
	await expect(page.locator(".miaQueue")).toContainText("Đang chờ MIA đọc");
	await expect(page.locator(".miaQueueItem")).toHaveCount(3);
	release();
	await expect(page.locator(".exchange")).toHaveCount(2);
	expect(bodies).toHaveLength(2);
	expect(bodies[1].question).toBe("Tin chờ một\nTin chờ hai\nTin chờ ba");
	await expect(page.locator(".miaQueue")).toHaveCount(0);
});

test("history auto-saves, restores after reload, reopens old chat and imports across origins", async ({ page }) => {
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: { ...ready, experience: "public", requiresLogin: false } }));
	await page.route("**/api/intelligence/chat", (r) => r.fulfill({ json: { answer: "MIA nhớ cuộc trò chuyện này nè", references: [], requestId: "123e4567-e89b-42d3-a456-426614174000" } }));
	await page.goto("/chat/");
	await page.getByLabel("Tin nhắn").fill("MIA nhớ mình nha");
	await page.getByRole("button", { name: "Gửi", exact: true }).click();
	await expect(page.locator(".exchange")).toContainText("MIA nhớ cuộc trò chuyện này nè");
	await expect(page.getByRole("button", { name: "Đã tự lưu", exact: true })).toBeVisible();
	await page.waitForTimeout(400);
	await page.reload();
	await expect(page.locator(".exchange")).toContainText("MIA nhớ mình nha");
	await expect(page.locator(".exchange")).toContainText("MIA nhớ cuộc trò chuyện này nè");
	await page.getByRole("button", { name: "Lịch sử (1)", exact: true }).click();
	await expect(page.locator(".miaHistory")).toContainText("Đang trò chuyện");
	await expect(page.getByRole("button", { name: "Xuất lịch sử", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Trò chuyện mới", exact: true }).click();
	await expect(page.locator(".exchange")).toHaveCount(0);
	await page.getByRole("button", { name: "Lịch sử (1)", exact: true }).click();
	await page.locator(".miaHistoryItem button").first().click();
	await expect(page.locator(".exchange")).toContainText("MIA nhớ mình nha");
	const imported = JSON.stringify({ kind: "mia-chat-history", version: 1, threads: [{ id: "imported-1", name: "Cuộc từ bản cũ", updatedAt: Date.now() + 1000, turns: [{ q: "Câu ở bản cũ", a: "MIA qua bản mới rồi", personal: true, result: "done" }] }] });
	await page.getByRole("button", { name: "Lịch sử (1)", exact: true }).click();
	await page.getByLabel("Chọn tệp lịch sử").setInputFiles({ name: "mia-lich-su.json", mimeType: "application/json", buffer: Buffer.from(imported) });
	await expect(page.locator(".exchange")).toContainText("MIA qua bản mới rồi");
	await page.reload();
	await expect(page.locator(".exchange")).toContainText("Câu ở bản cũ");
});

test("welcome explains guest and free account without forcing sign-up", async ({ page }) => {
	await page.route("**/api/intelligence/status", (r) => r.fulfill({ json: { cloud: "enabled", angel: "enabled", reason: "ready", experience: "public", requiresLogin: false } }));
	await page.goto("/chat/");
	const tiers = page.locator(".miaAccessTiers");
	await expect(tiers).toContainText("không cần đăng ký");
	await expect(tiers).toContainText("Khách chưa đăng ký");
	await expect(tiers).toContainText("lịch sử tự lưu trên máy này");
	await expect(tiers).toContainText("Tài khoản miễn phí");
	await expect(tiers).toContainText("không ép đăng ký");
	await expect(tiers).toContainText("20 lượt sâu mỗi ngày");
	await expect(tiers).toContainText("100 lượt sâu mỗi ngày");
	await expect(tiers.getByRole("link", { name: "Đăng ký tài khoản miễn phí" })).toBeVisible();
});
