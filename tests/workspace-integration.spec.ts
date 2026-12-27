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
