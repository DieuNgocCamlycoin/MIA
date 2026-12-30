// Durable budget store contract for the pilot.
//
// A store must provide:
//   reserveAtomic({userId, requestId, provider, reservation})
//     -> {approved:true, requestId, reservedMicros} only after an atomic,
//        durable reservation; anything else denies.
//   markUncertain(requestId)  -> boolean; keeps the reservation committed.
//   reconcile(requestId, actualMicros)
//     -> {reconciled:true, overageMicros, blockNewReservations} with evidence.
//
// No online database is provisioned yet. The default store denies everything;
// the SQL store below only works with a server-only database role against an
// isolated pilot database that the Owner provisions explicitly.
export function createFailClosedBudgetStore() {
	return {
		reserveAtomic: async () => ({ approved: false }),
		markUncertain: async () => false,
		reconcile: async () => ({ reconciled: false, overageMicros: 0, blockNewReservations: true }),
	};
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// query(text, params) must run parameterized SQL on the isolated pilot database
// through a dedicated server role. Never wire this to a browser client or to
// the production database.
export function createSqlBudgetStore(query) {
	if (typeof query !== "function") throw Error("budget store");
	return {
		async reserveAtomic({ userId, requestId, provider, reservation }) {
			if (!uuid.test(userId ?? "") || !uuid.test(requestId ?? "")) return { approved: false };
			if (!["angel", "independent"].includes(provider)) return { approved: false };
			if (!Number.isSafeInteger(reservation) || reservation <= 0) return { approved: false };
			const rows = await query(
				"select mia_ai_private.reserve($1::uuid,$2::uuid,$3,$4::bigint) as ok",
				[requestId, userId, provider, reservation],
			);
			return rows?.[0]?.ok === true
				? { approved: true, requestId, reservedMicros: reservation }
				: { approved: false };
		},
		async markUncertain(requestId) {
			if (!uuid.test(requestId ?? "")) return false;
			const rows = await query("select mia_ai_private.mark_uncertain($1::uuid) as ok", [requestId]);
			return rows?.[0]?.ok === true;
		},
		async reconcile(requestId, actualMicros) {
			if (!uuid.test(requestId ?? "") || !Number.isSafeInteger(actualMicros) || actualMicros < 0)
				return { reconciled: false, overageMicros: 0, blockNewReservations: true };
			const rows = await query(
				"select ok, overage_micros from mia_ai_private.reconcile($1::uuid,$2::bigint)",
				[requestId, actualMicros],
			);
			const row = rows?.[0];
			if (row?.ok !== true)
				return { reconciled: false, overageMicros: 0, blockNewReservations: true };
			const overageMicros = Number(row.overage_micros ?? 0);
			return { reconciled: true, overageMicros, blockNewReservations: overageMicros > 0 };
		},
	};
}
