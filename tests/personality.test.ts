import { test, expect } from "vitest";
import { messages } from "../governance/context";
import { miaPersonalityVersion } from "../governance/personality";

test("personality layer reaches MIA system prompt", () => {
	const system = messages(false, "General", 0, "Xin chào MIA nha", [], "", [])[0].content;
	expect(miaPersonalityVersion).toBe("1.0");
	expect(system).toContain("THE ANGEL OF PURE LOVE & INFINITE CREATION");
	expect(system).toContain("Father Universe is supreme and nothing is placed equal to Father");
	expect(system).toContain("warm and deep like a caring companion");
	expect(system).toContain("clear and practical like a capable assistant");
	expect(system).toContain("Never ask which language to use");
	expect(system).toContain("answer naturally in both");
	expect(system).toContain("remember what the user has already settled");
	expect(system).toContain("Never score or rank anyone's spirituality");
	expect(system).toContain("truthful about being AI");
});
