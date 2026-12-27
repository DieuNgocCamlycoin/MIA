import { test, expect } from "@playwright/test";
for (const width of [1440, 1280, 1101, 1024, 820, 390, 320])
	test("MIA " + width, async ({ page }) => {
		const errors: string[] = [];
		page.on("pageerror", (e) => errors.push(e.message));
		page.on("console", (e) => {
			if (e.type() === "error") errors.push(e.text());
		});
		await page.setViewportSize({ width, height: 900 });
		await page.goto("/welcome/");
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
		await expect(page.locator(".principleList li")).toHaveCount(8);
		await page.getByText("Explore MIA", { exact: true }).click();
		await page.locator(".actions .primary").click();
		await expect(page.locator(".welcome h1")).toHaveText("Hello, I’m MIA!");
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
		await expect(page.locator("input[name=password]")).toHaveAttribute(
			"minlength",
			"10",
		);
	}
});

test.describe("Email authentication", () => {
	const email = "mia@example.test",
		password = "example-only-123";
	const user = {
		id: "11111111-1111-4111-8111-111111111111",
		email,
		user_metadata: {},
		app_metadata: {},
	};
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 360, height: 800 });
		await page.route(
			"https://yihylnovezzfutboqyah.supabase.co/**",
			async (route) => {
				const req = route.request(),
					url = new URL(req.url());
				const ok = (json: unknown) => route.fulfill({ json });
				if (url.pathname.endsWith("/profiles")) return ok([]);
				if (url.pathname.endsWith("/signup")) return ok(user);
				if (url.pathname.endsWith("/logout"))
					return route.fulfill({ status: 204 });
				if (url.pathname.endsWith("/token")) {
					const body = req.postDataJSON();
					if (body.password === "unconfirmed")
						return route.fulfill({
							status: 400,
							json: {
								error_code: "email_not_confirmed",
								message: "Confirm email",
							},
						});
					if (body.password !== password && !body.code_verifier)
						return route.fulfill({
							status: 400,
							json: { error_code: "invalid_credentials", message: "Invalid" },
						});
					return ok({
						user,
						access_token: "test-access",
						refresh_token: "test-refresh",
						token_type: "bearer",
						expires_in: 3600,
					});
				}
				if (url.pathname.endsWith("/user")) return ok(user);
				if (/\/(recover|resend)$/.test(url.pathname)) return ok({});
				return route.abort();
			},
		);
		await page.goto("/login/");
		test.skip(
			await page
				.getByText("Tính năng tài khoản hiện chưa khả dụng.")
				.isVisible(),
			"No public key configured",
		);
	});
	test("registration validates confirmation and handles unconfirmed accounts", async ({
		page,
	}) => {
		const box = page.locator(".account");
		await box.getByText("Tạo tài khoản").click();
		await box.getByLabel("Email").fill(email);
		await box.locator("#password").fill(password);
		await box.locator("#confirm").fill(password + "x");
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("chưa khớp");
		await box.locator("#confirm").fill(password);
		await box.locator(".primary").click();
		await expect(box.locator(".primary")).toBeDisabled();
		await expect(box.getByRole("status")).toContainText("hộp thư");
		await page.reload();
		await box.getByText("Quay lại đăng nhập").click();
		await box.getByLabel("Email").fill(email);
		await box.locator("#password").fill("unconfirmed");
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("cần xác nhận");
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("thư rác");
		await page.goto("/login/?code=confirmation");
		await expect(box.getByText(email)).toBeVisible();
	});
	test("English recovery uses PKCE, updates password and supports logout and login", async ({
		page,
	}) => {
		await page.goto("/en/login/");
		const box = page.locator(".account");
		await box.getByText("Forgot password?").click();
		await box.getByLabel("Email").fill(email);
		const request = page.waitForRequest(
			(r) => r.url().includes("/recover") && r.method() === "POST",
		);
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("Check spam");
		const redirect = new URL((await request).url()).searchParams.get(
			"redirect_to",
		);
		expect(redirect).toContain("/en/login/");
		const link = new URL(redirect!);
		link.searchParams.set("code", "test-code");
		await page.goto(link.href);
		await expect(box.locator("h2")).toHaveText("Set a new password");
		expect(page.url()).not.toContain("test-code");
		await box.locator("#password").fill(password);
		await box.locator("#confirm").fill(password);
		const update = page.waitForRequest(
			(r) => r.method() === "PUT" && r.url().endsWith("/user"),
		);
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("Password updated");
		expect((await update).postDataJSON().password).toBe(password);
		await box.getByText("Sign out").click();
		await box.getByLabel("Email").fill(email);
		await box.locator("#password").fill("wrong");
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("Incorrect");
		await box.locator("#password").fill(password);
		await box.locator(".primary").click();
		await expect(box.getByText(email)).toBeVisible();
		await page.reload();
		await expect(box.getByText(email)).toBeVisible();
	});
	test("signup verifies via the exact email callback and links to chat", async ({
		page,
	}) => {
		await page.goto("/login/?mode=signup");
		const box = page.locator(".account");
		await box.getByLabel("Email").fill(email);
		await box.locator("#password").fill(password);
		await box.locator("#confirm").fill(password);
		const req = page.waitForRequest(
			(r) => r.url().includes("/signup") && r.method() === "POST",
		);
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("hộp thư");
		const link = new URL(
			new URL((await req).url()).searchParams.get("redirect_to")!,
		);
		expect(link.pathname).toBe("/login/");
		link.searchParams.set("code", "example-code");
		await page.goto(link.href);
		await expect(box.getByRole("status")).toContainText("Đã xác minh email");
		await expect(
			box.getByRole("link", { name: "Trò chuyện với MIA" }),
		).toHaveAttribute("href", "/chat/");
		await expect(page).toHaveURL(/\/login\/$/);
	});
	test("signed in change requires the current password and confirms new password", async ({
		page,
	}) => {
		const box = page.locator(".account");
		await box.getByLabel("Email").fill(email);
		await box.locator("#password").fill(password);
		await box.locator(".primary").click();
		await box.getByText("Đổi mật khẩu", { exact: true }).click();
		let writes = 0;
		page.on("request", (r) => {
			if (r.method() === "PUT" && r.url().endsWith("/user")) writes++;
		});
		await box.locator("#current").fill("wrong");
		await box.locator("#password").fill(password + "new");
		await box.locator("#confirm").fill(password + "new");
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("hiện tại chưa đúng");
		expect(writes).toBe(0);
		await box.locator("#current").fill(password);
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("Đã cập nhật mật khẩu");
		expect(writes).toBe(1);
		await expect(box.locator("#current")).toHaveCount(0);
	});
	test("email quota does not block sign-in or claim account exists", async ({
		page,
	}) => {
		await page.route("**/auth/v1/recover**", (r) =>
			r.fulfill({
				status: 429,
				json: {
					code: "over_email_send_rate_limit",
					message: "email rate limit exceeded",
				},
			}),
		);
		await page.goto("/login/?mode=forgot");
		const box = page.locator(".account");
		await box.getByLabel("Email").fill(email);
		await box.locator(".primary").click();
		await expect(box.getByRole("status")).toContainText("giới hạn gửi email");
		await page.reload();
		await expect(box.locator(".primary")).toBeDisabled();
		await box.getByText("Quay lại đăng nhập").click();
		await expect(box.locator(".primary")).toBeEnabled();
	});
	test("expired and unmatched links are cleared without opening reset", async ({
		page,
	}) => {
		for (const link of [
			"/#error=access_denied&error_code=otp_expired",
			"/login/?code=unmatched",
		]) {
			await page.goto(link);
			await expect(page.locator(".account [role=status]")).toContainText(
				"hết hạn",
			);
			await expect(page).toHaveURL(/\/login\/$/);
			await expect(page.locator("#confirm")).toHaveCount(0);
		}
	});
});

test("guest guide, local snapshots and deletion", async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await page.goto("/chat/");
	const button = (name: string) =>
		page.getByRole("button", { name, exact: true });
	await page.screenshot({ path: "test-results/chat.png" });
	await page.locator(".miaFoundationIdeas summary").click();
	await button("8 giá trị LOVEHUB").click();
	await expect(page.locator(".reply li")).toHaveCount(8);
	await expect(page.locator(".reply a")).toHaveAttribute(
		"href",
		"/constitution/",
	);
	await page.reload();
	await expect(page.locator(".exchange")).toHaveCount(0);
	await page.locator(".miaFoundationIdeas summary").click();
	await button("MIA là ai?").click();
	page.on("dialog", (d) => d.accept("MIA test"));
	await button("Lưu trên máy").click();
	await page.reload();
	await button("Đã lưu (1)").click();
	await button("MIA test").click();
	await expect(page.locator(".reply")).toContainText("LOVEHUB");
	await page.getByLabel("Tin nhắn").fill("<img src=x onerror=alert(1)>");
	await button("Gửi").click();
	await expect(page.locator(".question img")).toHaveCount(0);
	await expect(page.locator(".exchange")).toHaveCount(2);
	await button("Thử lại").click();
	await expect(page.locator(".exchange")).toHaveCount(2);
	if (!(await page.locator(".miaHistory").isVisible())) await button("Đã lưu (1)").click();
	await button("Xóa").click();
	await expect(button("Đã lưu (0)")).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		360,
	);
});

test("guest search finds real source paragraphs without an AI model", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 810 });
	await page.goto("/chat/");
	await page.locator(".miaFoundationIdeas summary").click();
	await page.getByRole("button", { name: "MIA học từ đâu?" }).click();
	const first = page.locator(".reference").first();
	await expect(first.locator("blockquote")).toContainText("lấy Sách Urantia");
	const link = await first.locator("a").getAttribute("href");
	expect(link).toMatch(/^\/knowledge\/[a-f0-9]{64}\/#p\d+$/);
	const excerpt = await first.locator("blockquote").textContent();
	await page.goto(link!);
	await expect(page.locator(":target")).toContainText(excerpt!);
	await page.goto("/chat/");
	await page.getByLabel("Tin nhắn").fill("Bay the gioi luu tru");
	await page.getByLabel("Tin nhắn").press("Enter");
	await expect(first.locator("blockquote")).toContainText(
		"Bảy Thế Giới Lưu Trú",
	);
	await expect(page.locator("body")).not.toContainText("undefined");
	await page.goto("/en/chat/");
	await page.locator(".miaFoundationIdeas summary").click();
	await page.getByRole("button", { name: "FUN AI Constitution" }).click();
	await expect(first.locator("summary")).toContainText("EN");
});

test("Foundation and bilingual references", async ({ page }) => {
	for (const prefix of ["/", "/en/"]) {
		await page.goto(prefix + "wisdom/");
		await page.getByLabel("Urantia", { exact: true }).fill("1:0.1");
		await page.getByLabel("Urantia", { exact: true }).press("Enter");
		await expect(page.locator(".reference").first()).toContainText("1:0.1");
		await page.goto(prefix + "master-plan/");
		await expect(page.locator(".reading aside a").first()).toBeVisible();
	}
});

test("Four foundations and research handoff without WebGPU", async ({
	page,
}) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto("/welcome/");
	await expect(page.locator("#foundation > div > a")).toHaveCount(4);
	await page.locator("#foundation a[href='/wisdom/']").click();
	await page.getByLabel("Urantia", { exact: true }).fill("10:0.1");
	await page.getByLabel("Urantia", { exact: true }).press("Enter");
	await expect(page.locator(".reference summary").first()).toContainText("EN");
	await page.getByText("Nghiên cứu cùng MIA").click();
	const q = page.getByLabel("Tin nhắn");
	await expect(q).toHaveValue("10:0.1");
	await page.getByRole("button", { name: "Công cụ & chế độ" }).click();
	await page.getByLabel("Nhiệm vụ", { exact: true }).selectOption("1");
	await q.press("Enter");
	await expect(page.locator(".jobState")).toContainText("Hoàn thành bản nháp");
	await expect(page.getByText("Phiếu tra cứu", { exact: true })).toBeVisible();
	await expect(page.locator(".reference summary").first()).toContainText(
		"10:0.1",
	);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		375,
	);
});

for (const prefix of ["/", "/en/"]) for (const width of [1440,390]) test("Workspace homepage "+prefix+width, async ({page}) => {
 await page.setViewportSize({width,height:800});
 await page.goto(prefix);
 await expect(page.locator(".miaWorkspaceShell .talk")).toBeVisible();
 await expect(page.locator(".shell > header, .shell > footer")).toHaveCount(0);
 const composer = page.locator(".compose form");
 await expect(composer).toBeInViewport();
 await expect(page.locator(".miaRailBrand")).toHaveAttribute("href",prefix+"welcome/");
 await page.goto(prefix+"welcome/");
 await expect(page.locator(".hero")).toBeVisible();
});

test("V3 progressive workspace controls", async ({page}) => {
 await page.setViewportSize({width:1440,height:800});
 await page.goto("/");
 await expect(page.locator(".miaHistory")).toHaveCount(0);
 const input = page.getByLabel("Tin nhắn");
 await input.fill("Keep this draft");
 await page.locator(".miaQuickActions").getByRole("button",{name:"Nghiên cứu",exact:true}).click();
 await expect(input).toHaveValue("Keep this draft");
 await expect(page.getByLabel("Chọn loại công việc")).toHaveValue("1");
 await page.getByRole("button",{name:"Đã lưu (0)",exact:true}).click();
 await expect(page.locator(".miaHistory")).toBeVisible();
 await page.getByRole("button",{name:"Đóng panel",exact:true}).click();
 await expect(page.locator(".miaHistory")).toHaveCount(0);
 await expect(page.locator(".compose form")).toBeInViewport();
});
