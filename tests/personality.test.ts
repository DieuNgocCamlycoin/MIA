import { test, expect } from "vitest";
import { messages } from "../governance/context";
import { miaPersonalityVersion } from "../governance/personality";
import { wantsSources } from "../src/source-intent";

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

test("sources are shown only on request, research or Urantia work", () => {
	const system = messages(false, "General", 0, "Xin chào MIA nha", [], "", [])[0].content;
	expect(system).toContain("Do not attach sources, citations, reference numbers or a source list in ordinary chat");
	expect(wantsSources("xin chào bé iu")).toBe(false);
	expect(wantsSources("MIA là ai?")).toBe(false);
	expect(wantsSources("Cho mình nguồn cảm hứng hôm nay")).toBe(false);
	expect(wantsSources("Cho mình nguồn của câu đó nha")).toBe(true);
	expect(wantsSources("Trích nguyên văn giúp mình")).toBe(true);
	expect(wantsSources("Please show your sources")).toBe(true);
	expect(wantsSources("Nghiên cứu chủ đề này", 1)).toBe(true);
	expect(wantsSources("Sách Urantia nói gì về Cha?")).toBe(true);
	expect(wantsSources("Paper 1 nói gì?")).toBe(true);
});
