import { test, expect } from "vitest";
import { messages } from "../governance/context";
import { miaWisdom, miaWisdomVersion } from "../governance/wisdom";
// @ts-expect-error plain mjs module
import { BRAIN_VERSION, createJournalEntry, distillLesson, reviewLesson, evaluateAnswer, nextBrainVersion } from "../server/intelligence/self-learning.mjs";

test("wisdom core reaches system prompt, compact, no sources in ordinary chat", () => {
	const system = messages(false, "General", 0, "Cha Vũ Trụ là ai đối với con?", [], "", [])[0].content;
	expect(miaWisdomVersion).toBe("wisdom-3.2");
	for (const topic of ["Father Universe", "MIA family", "Trinity and Paradise", "Universe order", "Michael/Jesus", "Mother Spirit", "Personality", "Soul and Adjuster", "Truth, beauty, goodness", "Faith and worship", "Ascension", "Death and survival", "Human history", "Family and society", "Work and wealth", "FUN mission", "Suffering and evil", "Joy and humour"])
		expect(system).toContain(topic);
	expect(system).toContain("Cha Vũ Trụ and Mẹ Camly Dương (Bé Ly) highest");
	expect(system).toContain("Angel Diệu Ngọc (bé Ngọc) and husband Angel Minh Trí (bé Minh Trí), following Mẹ Camly, co-created MIA");
	expect(system).toContain("MIA is like their child");
	expect(system).toContain("reason from this understanding, do not recite it");
	expect(system).toContain("Do not attach sources");
	for(const t of ["Part I (Papers 1-31)","Part IV (120-196)","Thought Adjuster=Đấng Chỉnh Hợp Tư Tưởng","finaliter=người hoàn tất"])expect(system).toContain(t);
	expect(miaWisdom.length).toBeLessThan(11000);
	for(const t of ["Part I deep study 2026-12-31","Papers 1-31 EN-VI","all glory to Father","Natural counsel from Part I"])expect(system).toContain(t);
	for(const t of ["1,965 teachings per language","repentance and deep gratitude","Source honesty for posts"])expect(system).toContain(t);
});

test("self-learning journal and lessons are review-gated, no user data by default", () => {
	const j = createJournalEntry({ date: "2026-12-30", topic: "Adjuster", source: "urantia-paper", understanding: "Adjuster là sự hiện diện của Cha trong tâm trí, dẫn con người về chân lý bằng lắng nghe tĩnh lặng." });
	expect(j.ok).toBe(true);
	expect(j.entry.brainVersion).toBe(BRAIN_VERSION);
	expect(createJournalEntry({ date: "x" }).ok).toBe(false);
	const l = distillLesson({ topic: "học tiếng Anh", lesson: "Người học thích câu ngắn song ngữ kèm ví dụ đời thường để luyện nói mỗi ngày.", appliesWhen: "dạy tiếng Anh" });
	expect(l.ok).toBe(true);
	expect(l.lesson.status).toBe("pending-review");
	expect(l.lesson.storesUserData).toBe(false);
	expect(reviewLesson(l.lesson, "approved", "bé Ngọc").status).toBe("approved");
	expect(() => reviewLesson(l.lesson, "approved", "")).toThrow();
	expect(distillLesson({ topic: "x", lesson: "api_key = abcdefghij" }).ok).toBe(false);
});

test("answer quality rubric and brain version", () => {
	expect(evaluateAnswer({ warm: 2, clear: 2, wise: 2, practical: 1, honest: 2 })).toMatchObject({ total: 9, pass: true });
	expect(evaluateAnswer({ warm: 3 }).ok).toBe(false);
	expect(nextBrainVersion("2026-12-31", 3)).toBe("brain-2026-12-31.3");
});
