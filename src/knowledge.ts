export type Citation = {
	origin?: string;
	title: string;
	url: string;
	excerpt: string;
	lang: string;
};
export type Entry = {
	source?: string;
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
export type KnowledgeReader = <T>(file: string) => Promise<T>;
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
	book = false,
	reader: KnowledgeReader = read,
): Promise<Citation[]> {
	const match = question.match(/\b(\d{1,3}:\d+\.\d+)\b/);
	if (match) {
		const refs = await exact(match[1], en, reader);
		return refs.length || en ? refs : exact(match[1], true, reader);
	}
	const query = normalize(question);
	const foundation =
		/mia (can |nen )?(hoc|lay kien thuc).*dau|^(nen tang tri thuc|nguon (kien|tri) thuc)( cua mia)?( la gi)?$|where does mia learn|mia s knowledge|knowledge foundation/.test(
			query,
		);
	const words = terms(
		book
			? query.replace(/\burantia\b/g, "")
			: foundation
				? "nen tang tri thuc"
				: question,
	).slice(0, 16);
	if (!words.length) return [];
	const { documents, parts } = await reader<Catalog>(
		book ? `urantia-${en ? "en" : "vi"}` : "catalog",
	);
	const keys = [...new Set(words.map(bucket))].filter((k) => parts[k]);
	const files = new Map(
		await Promise.all(
			keys.map(
				async (k) =>
					[k, await reader<Record<string, number[]>>(parts[k])] as const,
			),
		),
	);
	const scores = new Map<number, number>();
	let weight = 0;
	for (const w of words) {
		const group = files.get(bucket(w));
		const hits = group && Object.hasOwn(group, w) ? group[w] : [];
		const importance = hits.length
			? 1 / Math.sqrt(1 + hits.length)
			: book
				? 0.05
				: 0.28;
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
					// Partial title matches (e.g. "master plan", "lovehub") should
					// outrank incidental body mentions in other documents.
					(1 +
						0.6 *
							(words.filter((w) =>
								normalize(doc.title).split(" ").includes(w),
							).length /
								words.length)) *
					(foundation && doc.id === "urantia-philosophy.txt" ? 8 : 1) *
					(doc.lang === (en ? "en" : "vi") ? 1.35 : 1),
			};
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, 10);
	const texts = new Map(
		await Promise.all(
			[...new Set(ranked.map((r) => r.doc.hash))].map(
				async (h) => [h, await reader<string[]>(h)] as const,
			),
		),
	);
	return ranked
		.map(({ doc, line, score }) => {
			const excerpt = texts.get(doc.hash)?.[line];
			if (!excerpt) throw Error("Passage unavailable");
			const exact = normalize(excerpt).includes(words.join(" "));
			return {
				origin: doc.source,
				title:
					doc.title +
					(doc.source
						? " · " +
							(excerpt.match(/^\s*(\d+:\d+\.\d+)/)?.[1] ?? `§ ${line + 1}`)
						: ""),
				url: `/knowledge/${doc.hash}/#p${line + 1}`,
				lang: doc.lang,
				excerpt,
				score: score * (exact ? 2 : 1),
			};
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, 3);
}

export async function exact(ref: string, en: boolean, reader: KnowledgeReader = read): Promise<Citation[]> {
	const scope = en ? "urantia-en" : "urantia-vi";
	const [catalog, refs] = await Promise.all([
		reader<Catalog>(scope),
		reader<Record<string, [number, number][]>>(`${scope}-refs`),
	]);
	if (!/^\d+:\d+\.\d+$/.test(ref) || !refs[ref]) return [];
	return Promise.all(
		refs[ref].map(async ([i, line]) => {
			const doc = catalog.documents[i],
				excerpt = (await reader<string[]>(doc.hash))[line];
			if (excerpt.trimStart().match(/^\d+:\d+\.\d+/)?.[0] !== ref)
				throw Error("Reference mismatch");
			return {
				title: `${doc.title} · ${ref}`,
				origin: doc.source,
				url: `/knowledge/${doc.hash}/#p${line + 1}`,
				lang: doc.lang,
				excerpt,
			};
		}),
	);
}
