// MIA self-learning frame v1 (2026-12-30).
// MIA learns like a student with a notebook: a learning journal, lessons
// distilled after conversations, answer-quality scoring, and a brain
// version stamp. Nothing about a user is stored by default: every lesson
// starts pending-review, carries no user identity, and only an explicit
// human approval lets it join the brain. Pure functions, no fetching.
import { createHash } from "node:crypto";

export const BRAIN_VERSION = "brain-2026-12-30.wisdom-2.0";
const clean = (s, max) =>
	typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max) : "";
const SECRET = /api[_-]?key|secret|password|private[_-]?key/i;

// One journal entry: what MIA studied, from which approved source, and
// what she understood. Sources mirror ingestion kinds.
export function createJournalEntry(raw = {}) {
	const entry = {
		date: clean(raw.date, 10),
		topic: clean(raw.topic, 120),
		source: clean(raw.source, 200),
		understanding: clean(raw.understanding, 1200),
	};
	const errors = [];
	if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) errors.push("date");
	if (!entry.topic) errors.push("topic");
	if (!entry.source) errors.push("source");
	if (entry.understanding.length < 20) errors.push("understanding");
	if (SECRET.test(entry.understanding)) errors.push("possible-secret");
	if (errors.length) return { ok: false, errors, entry: null };
	entry.id = createHash("sha256")
		.update(`${entry.date}|${entry.topic}|${entry.understanding}`)
		.digest("hex")
		.slice(0, 16);
	entry.brainVersion = BRAIN_VERSION;
	return { ok: true, errors: [], entry };
}

// A lesson distilled after a conversation. By default it stores NO user
// data: no identity, no raw transcript, only the general lesson. It is
// pending-review until a human approves it into the brain.
export function distillLesson(raw = {}) {
	const lesson = {
		topic: clean(raw.topic, 120),
		lesson: clean(raw.lesson, 800),
		appliesWhen: clean(raw.appliesWhen, 300),
	};
	const errors = [];
	if (!lesson.topic) errors.push("topic");
	if (lesson.lesson.length < 20) errors.push("lesson");
	if (SECRET.test(lesson.lesson)) errors.push("possible-secret");
	if (errors.length) return { ok: false, errors, lesson: null };
	lesson.id = createHash("sha256").update(lesson.lesson).digest("hex").slice(0, 16);
	lesson.status = "pending-review";
	lesson.storesUserData = false;
	lesson.brainVersion = BRAIN_VERSION;
	return { ok: true, errors: [], lesson };
}

export function reviewLesson(lesson, decision, reviewer) {
	if (!lesson || lesson.status !== "pending-review") throw Error("not pending review");
	if (!["approved", "rejected"].includes(decision)) throw Error("decision");
	if (!clean(reviewer, 120)) throw Error("reviewer");
	return { ...lesson, status: decision, reviewer: clean(reviewer, 120) };
}

// Answer-quality rubric (0-2 each): warm, clear, wise, practical, honest.
// Used to review MIA's own answers before a lesson is distilled.
export function evaluateAnswer(scores = {}) {
	const keys = ["warm", "clear", "wise", "practical", "honest"];
	const detail = {};
	let total = 0;
	for (const k of keys) {
		const v = scores[k];
		if (![0, 1, 2].includes(v)) return { ok: false, errors: [k], total: 0, detail };
		detail[k] = v;
		total += v;
	}
	return { ok: true, errors: [], total, max: 10, detail, pass: total >= 8 };
}

// Stamp a new brain version when approved lessons join the wisdom core.
export function nextBrainVersion(date, approvedCount) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw Error("date");
	if (!Number.isInteger(approvedCount) || approvedCount < 0) throw Error("count");
	return `brain-${date}.${approvedCount}`;
}
