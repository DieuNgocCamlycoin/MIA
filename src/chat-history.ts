export type HistoryTurn = {
	q: string;
	a: string;
	personal?: boolean;
	result?: "done" | "failed" | "blocked" | "stopped" | "working";
	started?: number;
	[key: string]: unknown;
};

export type StoredThread<Turn extends HistoryTurn = HistoryTurn> = {
	id: string;
	name: string;
	turns: Turn[];
	ownerId?: string;
	createdAt?: number;
	updatedAt?: number;
};

const MAX_THREADS = 200;
const MAX_TURNS = 500;

function finiteTime(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) && value > 0
		? value
		: undefined;
}

export function validThread<Turn extends HistoryTurn = HistoryTurn>(
	value: unknown,
): StoredThread<Turn> | null {
	if (!value || typeof value !== "object") return null;
	const raw = value as Record<string, unknown>;
	if (
		typeof raw.id !== "string" ||
		!/^[\w-]{1,80}$/.test(raw.id) ||
		typeof raw.name !== "string" ||
		!Array.isArray(raw.turns) ||
		raw.turns.length > MAX_TURNS ||
		(raw.ownerId !== undefined && typeof raw.ownerId !== "string")
	)
		return null;
	const turns: Turn[] = [];
	for (const item of raw.turns) {
		if (!item || typeof item !== "object") return null;
		const turn = item as Record<string, unknown>;
		if (
			typeof turn.q !== "string" ||
			typeof turn.a !== "string" ||
			turn.q.length > 10000 ||
			turn.a.length > 50000
		)
			return null;
		turns.push({
			...turn,
			// A turn that was still working when the page closed can be retried
			// after restore; it must not look like MIA is thinking forever.
			result: turn.result === "working" ? "blocked" : turn.result,
		} as Turn);
	}
	const started = turns.reduce(
		(latest, turn) => Math.max(latest, finiteTime(turn.started) ?? 0),
		0,
	);
	return {
		id: raw.id,
		name: raw.name.slice(0, 90),
		turns,
		ownerId: raw.ownerId as string | undefined,
		createdAt: finiteTime(raw.createdAt),
		updatedAt: finiteTime(raw.updatedAt) ?? (started || undefined),
	};
}

export function sortThreads<Turn extends HistoryTurn>(
	threads: StoredThread<Turn>[],
): StoredThread<Turn>[] {
	return [...threads].sort(
		(a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0),
	);
}

export function mergeThreads<Turn extends HistoryTurn>(
	current: StoredThread<Turn>[],
	incoming: StoredThread<Turn>[],
): StoredThread<Turn>[] {
	const byId = new Map(current.map((thread) => [thread.id, thread]));
	for (const thread of incoming) {
		const existing = byId.get(thread.id);
		if (!existing || (thread.updatedAt ?? 0) >= (existing.updatedAt ?? 0))
			byId.set(thread.id, thread);
	}
	return sortThreads([...byId.values()]).slice(0, MAX_THREADS);
}

export function exportHistory<Turn extends HistoryTurn>(
	threads: StoredThread<Turn>[],
	exportedAt = Date.now(),
): string {
	return JSON.stringify(
		{
			kind: "mia-chat-history",
			version: 1,
			exportedAt,
			threads: sortThreads(threads).slice(0, MAX_THREADS),
		},
		null,
		2,
	);
}

export function parseHistoryImport<Turn extends HistoryTurn = HistoryTurn>(
	text: string,
	ownerId: string,
): StoredThread<Turn>[] {
	if (text.length > 10_000_000) throw new Error("history_too_large");
	const parsed: unknown = JSON.parse(text);
	const list = Array.isArray(parsed)
		? parsed
		: parsed && typeof parsed === "object" && "threads" in parsed
			? (parsed as { threads?: unknown }).threads
			: [parsed];
	if (!Array.isArray(list) || list.length > MAX_THREADS)
		throw new Error("history_invalid");
	const threads = list
		.map((item) => validThread<Turn>(item))
		.filter((thread): thread is StoredThread<Turn> => !!thread && thread.turns.length > 0)
		.map((thread) => ({
			...thread,
			// Imported history belongs to the person importing it on this
			// origin, so it is visible and continues under the current account.
			ownerId: ownerId || undefined,
			name: thread.name || thread.turns[0].q.slice(0, 48),
		}));
	if (!threads.length) throw new Error("history_empty");
	return sortThreads(threads);
}

export type HistoryRow = {
	id: string;
	owner_id: string;
	name: string;
	turns: unknown;
	created_at: string;
	updated_at: string;
};

// Account history sync mapping. Rows are validated with the same rules as
// local history, so a malformed server row can never break the chat screen.
export function threadToRow<Turn extends HistoryTurn>(
	thread: StoredThread<Turn>,
	ownerId: string,
): HistoryRow | null {
	if (!ownerId || !thread.turns.length) return null;
	const valid = validThread<Turn>({ ...thread, ownerId });
	if (!valid) return null;
	return {
		id: valid.id,
		owner_id: ownerId,
		name: valid.name || valid.turns[0].q.slice(0, 48),
		turns: valid.turns,
		created_at: new Date(valid.createdAt ?? valid.updatedAt ?? Date.now()).toISOString(),
		updated_at: new Date(valid.updatedAt ?? Date.now()).toISOString(),
	};
}

export function rowToThread<Turn extends HistoryTurn = HistoryTurn>(
	row: unknown,
	ownerId: string,
): StoredThread<Turn> | null {
	if (!row || typeof row !== "object" || !ownerId) return null;
	const raw = row as Record<string, unknown>;
	if (raw.owner_id !== ownerId) return null;
	const created = Date.parse(String(raw.created_at ?? ""));
	const updated = Date.parse(String(raw.updated_at ?? ""));
	return validThread<Turn>({
		id: raw.id,
		name: raw.name,
		turns: raw.turns,
		ownerId,
		createdAt: Number.isFinite(created) ? created : undefined,
		updatedAt: Number.isFinite(updated) ? updated : undefined,
	});
}
