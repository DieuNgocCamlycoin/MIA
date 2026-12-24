import { test, expect } from "vitest";
import { content } from "../src/data";
for (const en of [false, true])
	test("foundation " + en, () => {
		const c = content(en);
		expect(c.values).toHaveLength(8);
		expect(c.missions).toHaveLength(6);
		expect(c.capabilities).toHaveLength(6);
		expect(c.pillars).toHaveLength(7);
		expect(Object.keys(c.labels)).toEqual(Object.keys(content(!en).labels));
	});
import { projectUrl, validateKey } from "../src/backend";
test("MIA only accepts a public key", () => {
	expect(validateKey("")).toBeUndefined();
	expect(() => validateKey("sb_secret_" + "x".repeat(32))).toThrow();
	expect(() => validateKey("eyJ.invalid")).toThrow();
	expect(validateKey("sb_publishable_" + "x".repeat(32))).toBeDefined();
	expect(new URL(projectUrl).hostname).toBe("yihylnovezzfutboqyah.supabase.co");
});
