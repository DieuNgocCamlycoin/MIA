import {test,expect} from "@playwright/test";
for(const lang of ["/","/en/"])for(const width of [1440,390]){
 test("integrated routes "+lang+" "+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 for(const [route,selector] of [["",".miaChatCanvas"],["missions/",".missionRows"],["tasks/",".mia-task-main"],["artifacts/",".artifactMain"],["intelligence/",".intelligenceGrid"],["studio/",".studioBrief"],["wisdom/",".wisdomCompare"],["academy/",".studioBrief"],["daily-love/",".intelligenceGrid"]]){
 const response=await page.goto(lang+route);expect(response?.status()).toBe(200);await expect(page.locator(selector).first()).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 expect(errors).toEqual([]);
 });
}
test("mission to brief to unsent chat",async({page})=>{
 await page.goto("/en/missions/");
 await page.getByRole("button",{name:/Global User Research/}).click();
 await page.getByRole("link",{name:/Prepare task brief/}).click();
 await expect(page.getByLabel("Task goal")).toHaveValue("Research connection opportunities");
 await page.getByRole("button",{name:"Create task brief"}).click();
 await page.getByRole("button",{name:"Send brief to Chat"}).click();
 await expect(page.locator(".compose textarea")).toHaveValue(/Research connection opportunities/);
 await expect(page.locator(".exchange")).toHaveCount(0);
 expect(await page.evaluate(()=>sessionStorage.getItem("mia:task-handoff:1"))).toBeNull();
});
test("daily love is voluntary and resets",async({page})=>{
 await page.goto("/en/daily-love/");
 await page.getByRole("checkbox").first().check();
 await expect(page.getByRole("status")).toContainText("1/6");
 await page.getByRole("button",{name:"Reset selections"}).click();
 await expect(page.getByRole("status")).toContainText("0/6");
});

test("mission group filters and independent desktop panes",async({page})=>{
 await page.setViewportSize({width:1440,height:700});
 await page.goto("/en/missions/");
 const nav=page.locator(".missionNav"),pane=page.locator(".missionPane");
 await expect(page.locator(".missionRow")).toHaveCount(72);
 await expect(nav).toHaveCSS("overflow-y","auto");
 await expect(pane).toHaveCSS("overflow-y","auto");
 await pane.evaluate(e=>e.scrollTop=500);
 await expect.poll(()=>pane.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
 await expect.poll(()=>nav.evaluate(e=>e.scrollTop)).toBe(0);
 await nav.getByRole("button",{name:/09 · FUN 2027/}).click();
 await expect(page.locator(".missionRow")).toHaveCount(8);
 await expect(page.locator(".missionNumber").first()).toHaveText("65");
 await expect(page.locator(".missionNumber").last()).toHaveText("72");
 await expect(page.locator(".missionCount")).toContainText("8 / 8");
 await expect(pane.locator(".missionRole")).toHaveCount(0);
 await expect.poll(()=>pane.evaluate(e=>e.scrollTop)).toBe(0);
 await page.getByRole("textbox",{name:"Search missions"}).fill("Technology Credits");
 await expect(page.locator(".missionRow")).toHaveCount(1);
 await nav.getByRole("button",{name:/01 · FUN.Rich/}).click();
 await expect(page.locator(".missionRow")).toHaveCount(8);
 await expect(page.locator(".missionNumber").first()).toHaveText("01");
 await expect(page.getByRole("textbox",{name:"Search missions"})).toHaveValue("");
});
test("mobile group picker filters missions without overflowing",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/missions/");
 await page.getByRole("button",{name:/Nhóm chiến lược/}).click();
 await page.getByRole("button",{name:/09 · Phát triển nguồn lực/}).click();
 await expect(page.locator(".missionRow")).toHaveCount(8);
 await expect(page.locator(".missionNumber").first()).toHaveText("65");
 await expect(page.locator(".missionGroupToggle")).toHaveAttribute("aria-expanded","false");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Chat reflects locked gateway without sending question to cloud",async({page})=>{
 let posts=0;
 await page.route("**/api/intelligence/status",route=>route.fulfill({json:{cloud:"locked",angel:"locked",reason:"activation_pending"}}));
 await page.route("**/api/intelligence/chat",route=>{posts++;return route.fulfill({status:503,json:{error:"activation_pending"}})});
 await page.goto("/en/chat/");
 await expect(page.locator(".miaGatewayStatus")).toHaveText("Knowledge library ready · Angel Cloud AI awaiting pilot");
 await expect(page.locator(".miaLeanIdeas button")).toHaveCount(4);
 await expect(page.getByRole("button",{name:"Tools & modes"})).toHaveCount(0);
 await expect(page.locator(".miaQuickActions")).toHaveCount(0);
 await expect(page.getByRole("button",{name:/on-device AI/i})).toHaveCount(0);
 await expect(page.locator("body")).not.toContainText("Hugging Face");
 await page.getByRole("textbox",{name:"Message"}).fill("Who is MIA?");
 await page.getByRole("button",{name:"Send",exact:true}).click();
 await expect(page.locator(".exchange")).toHaveCount(1);
 expect(posts).toBe(0);
});

test("enabled gateway without cloud-chat build flag still sends nothing",async({page})=>{
 let posts=0;
 await page.route("**/api/intelligence/status",route=>route.fulfill({json:{cloud:"enabled",angel:"locked",reason:"ready"}}));
 await page.route("**/api/intelligence/chat",route=>{posts++;return route.fulfill({status:503,json:{error:"activation_pending"}})});
 await page.goto("/en/chat/");
 await expect(page.locator(".miaGatewayStatus")).toContainText("Angel Cloud AI awaiting pilot");
 await page.getByRole("textbox",{name:"Message"}).fill("Who is MIA?");
 await page.getByRole("button",{name:"Send",exact:true}).click();
 await expect(page.locator(".exchange")).toHaveCount(1);
 expect(posts).toBe(0);
});
test("mobile chat composer fits without horizontal overflow",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.route("**/api/intelligence/status",route=>route.fulfill({json:{cloud:"locked",angel:"locked",reason:"activation_pending"}}));
 await page.goto("/chat/");
 await expect(page.locator(".compose textarea")).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
