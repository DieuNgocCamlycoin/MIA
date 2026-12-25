export type Citation = {
	title: string;
	url: string;
	excerpt: string;
	lang: string;
};
export type Entry = {
	title: string;
	id: string;
	lang: string;
	hash: string;
	offset: number;
	count: number;
};
export type Catalog = { documents: Entry[]; parts: Record<string, string> };
export function normalize(s: string) {
	return s
		.toLowerCase()
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.replaceAll("đ", "d")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}
const ignore = new Set(
	"la gi ve cua co nhu nao toi ban hay cho biet nhung cac trong duoc den voi the is of to a what about how does are in please tell me and".split(
		" ",
	),
);
export function terms(s: string) {
	return [
		...new Set(
			normalize(s)
				.split(" ")
				.filter((w) => w.length > 1 && !ignore.has(w)),
		),
	];
}
export function bucket(word: string) {
	let n = 0;
	for (const c of word) n = (n * 31 + c.charCodeAt(0)) % 16;
	return String(n);
}
async function read<T>(file: string): Promise<T> {
	const response = await fetch(`/knowledge/${file}.json`, {
		signal: AbortSignal.timeout(5000),
	});
	if (!response.ok) throw Error("Index unavailable");
	return response.json();
}
export async function lookup(
	question: string,
	en: boolean,
): Promise<Citation[]> {
	const query = normalize(question);
	const foundation =
		/mia (can |nen )?(hoc|lay kien thuc).*dau|^(nen tang tri thuc|nguon (kien|tri) thuc)( cua mia)?( la gi)?$|where does mia learn|mia s knowledge|knowledge foundation/.test(
			query,
		);
	const words = terms(foundation ? "nen tang tri thuc" : question).slice(0, 16);
	if (!words.length) return [];
	const { documents, parts } = await read<Catalog>("catalog");
	const keys = [...new Set(words.map(bucket))].filter((k) => parts[k]);
	const files = new Map(
		await Promise.all(
			keys.map(
				async (k) =>
					[k, await read<Record<string, number[]>>(parts[k])] as const,
			),
		),
	);
	const scores = new Map<number, number>();
	let weight = 0;
	for (const w of words) {
		const group = files.get(bucket(w));
		const hits = group && Object.hasOwn(group, w) ? group[w] : [];
		const importance = hits.length ? 1 / Math.sqrt(1 + hits.length) : 0.28;
		weight += importance;
		for (const id of hits) scores.set(id, (scores.get(id) ?? 0) + importance);
	}
	const ranked = [...scores]
		.filter(([, score]) => score >= weight * 0.45)
		.map(([id, score]) => {
			const doc = documents.find(
				(d) => id >= d.offset && id < d.offset + d.count,
			);
			if (!doc) throw Error("Index mismatch");
			return {
				doc,
				line: id - doc.offset,
				score:
					score *
					(normalize(doc.title).includes(words.join(" ")) ? 1.8 : 1) *
					(foundation && doc.id === "urantia-philosophy.txt" ? 8 : 1) *
					(doc.lang === (en ? "en" : "vi") ? 1.35 : 1),
			};
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, 10);
	const texts = new Map(
		await Promise.all(
			[...new Set(ranked.map((r) => r.doc.hash))].map(
				async (h) => [h, await read<string[]>(h)] as const,
			),
		),
	);
	return ranked
		.map(({ doc, line, score }) => {
			const excerpt = texts.get(doc.hash)?.[line];
			if (!excerpt) throw Error("Passage unavailable");
			const exact = normalize(excerpt).includes(words.join(" "));
			return {
				title: doc.title,
				url: `/knowledge/${doc.hash}/#p${line + 1}`,
				lang: doc.lang,
				excerpt,
				score: score * (exact ? 2 : 1),
			};
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, 3);
}
