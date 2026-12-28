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
	const baseWords = terms(
		book
			? query.replace(/\burantia\b/g, "")
			: foundation
				? "nen tang tri thuc"
				: question,
	).slice(0, 16);
	const words = baseWords;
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
	// Document-level evidence: a paper with many matching passages is more
	// likely the paper the question is about than one incidental mention.
	const docOf = (id: number) => {
		let lo = 0,
			hi = documents.length - 1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			const d = documents[mid];
			if (id < d.offset) hi = mid - 1;
			else if (id >= d.offset + d.count) lo = mid + 1;
			else return d;
		}
		return undefined;
	};
	const docHits = new Map<string, number>();
	for (const id of scores.keys()) {
		const doc = docOf(id);
		if (doc) docHits.set(doc.id + doc.lang, (docHits.get(doc.id + doc.lang) ?? 0) + 1);
	}
	const ranked = [...scores]
		.filter(([, score]) => score >= weight * 0.45)
		.map(([id, score]) => {
			const doc = docOf(id);
			if (!doc) throw Error("Index mismatch");
			return {
				doc,
				line: id - doc.offset,
				score:
					score *
					(1 + 0.35 * Math.log1p(docHits.get(doc.id + doc.lang) ?? 0)) *
					(normalize(doc.title).includes(baseWords.join(" ")) ? 3.2 : 1) *
					// Title coverage: the paper whose title contains most of the
					// question terms is usually the paper being asked about.
					(1 +
						1.6 *
							(baseWords.filter((w) =>
								normalize(doc.title).split(" ").includes(w),
							).length /
								baseWords.length) **
								2) *
					// Header chunks (book/part/paper title lines) carry no
					// paragraph reference; prefer citable passages.
					(book && id - doc.offset < 6 ? 0.45 : 1) *
					(foundation && doc.id === "urantia-philosophy.txt" ? 8 : 1) *
					(doc.lang === (en ? "en" : "vi") ? 1.35 : 1),
			};
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, 25);
	const texts = new Map(
		await Promise.all(
			[...new Set(ranked.map((r) => r.doc.hash))].map(
				async (h) => [h, await reader<string[]>(h)] as const,
			),
		),
	);
	const passages = ranked
		.map(({ doc, line, score }) => {
			const excerpt = texts.get(doc.hash)?.[line];
			if (!excerpt) throw Error("Passage unavailable");
			const exact = normalize(excerpt).includes(baseWords.join(" "));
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
				// Prefer passages carrying a verifiable paragraph reference
				// over header/continuation chunks cited only by position.
				score:
					score *
					(exact ? 4 : 1) *
					(doc.source
						? /^\s*\d+:\d+\.\d+/.test(excerpt)
							? 1.7
							: 0.55
						: 1),
			};
		})
		.sort((a, b) => b.score - a.score);
	// Diversify the head of the list across documents: two passages from the
	// same paper rarely help more than the best passage of the next paper,
	// and a single incidental paper must not crowd out the titled one.
	const picked: typeof passages = [];
	const perDoc = new Map<string, number>();
	const pool = [...passages];
	while (pool.length && picked.length < 3) {
		let best = 0;
		for (let i = 1; i < pool.length; i++) {
			const key = (r: (typeof passages)[number]) => r.title.split(" · ")[0] + r.lang;
			const adjusted = (r: (typeof passages)[number]) =>
				r.score * 0.22 ** (perDoc.get(key(r)) ?? 0);
			if (adjusted(pool[i]) > adjusted(pool[best])) best = i;
		}
		const [choice] = pool.splice(best, 1);
		const key = choice.title.split(" · ")[0] + choice.lang;
		perDoc.set(key, (perDoc.get(key) ?? 0) + 1);
		picked.push(choice);
	}
	return picked;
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
