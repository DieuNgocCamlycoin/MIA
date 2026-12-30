// Preview-only pilot counter (Owner decision 2026-12-29: simple path, no
// new Supabase project). One allowlisted account on a separate Preview
// environment; existing Auth is used for identity only and no pilot data is
// written to the production database.
//
// DURABILITY LIMIT, stated plainly: this counter lives in one server
// isolate's memory. It resets when the isolate restarts and is not shared
// across isolates, so it is a brake, not a durable ledger. The hard cost
// backstop is the spend limit set on the Angel AI key itself plus the
// Emergency Stop env switch. A separate durable database is required
// before expanding beyond the single pilot account.
export function createPreviewCounter({
	globalDailyMicros,
	globalMonthlyMicros,
	userDailyMicros,
	userMonthlyMicros,
	dailyTurnCap = 100,
	identityDailyTurnCap = null,
	guestDailyTurnCap = null,
	now = () => new Date(),
} = {}) {
	const caps = [globalDailyMicros, globalMonthlyMicros, userDailyMicros, userMonthlyMicros];
	// Friendly brake (Owner feedback 2026-12-30): public experience may use
	// up to 900/day of the 1,000 Angel free turns, keeping 100 in reserve,
	// with a generous per-identity brake so normal conversation never feels
	// cut off while one visitor still cannot drain the whole day.
	if (!caps.every((v) => Number.isSafeInteger(v) && v > 0) || !Number.isSafeInteger(dailyTurnCap) || dailyTurnCap <= 0 || dailyTurnCap > 900)
		throw new Error("counter_caps");
	if (identityDailyTurnCap !== null && (!Number.isSafeInteger(identityDailyTurnCap) || identityDailyTurnCap <= 0 || identityDailyTurnCap > 100))
		throw new Error("counter_caps");
	if (guestDailyTurnCap !== null && (!Number.isSafeInteger(guestDailyTurnCap) || guestDailyTurnCap <= 0 || guestDailyTurnCap > (identityDailyTurnCap ?? 100)))
		throw new Error("counter_caps");
	const reservations = new Map(); // requestId -> {userId, micros, state, day, month}
	const dayKey = (d) => d.toISOString().slice(0, 10);
	const monthKey = (d) => d.toISOString().slice(0, 7);
	function committed(userId, day, month) {
		let globalDay = 0, globalMonth = 0, userDay = 0, userMonth = 0;
		for (const r of reservations.values()) {
			if (r.month === month) {
				globalMonth += r.micros;
				if (r.userId === userId) userMonth += r.micros;
			}
			if (r.day === day) {
				globalDay += r.micros;
				if (r.userId === userId) userDay += r.micros;
			}
		}
		return { globalDay, globalMonth, userDay, userMonth };
	}
	return {
		async reserveAtomic({ userId, requestId, reservation, anonymous = false }) {
			if (!userId || !requestId || !Number.isSafeInteger(reservation) || reservation <= 0)
				return { approved: false };
			if (reservations.has(requestId)) return { approved: false }; // no replay
			const at = now();
			const day = dayKey(at), month = monthKey(at);
			const used = committed(userId, day, month);
			const turnsToday = [...reservations.values()].filter((r) => r.day === day).length;
			if (turnsToday >= dailyTurnCap) return { approved: false, reason: "global" };
			const identityCap = anonymous && guestDailyTurnCap !== null ? guestDailyTurnCap : identityDailyTurnCap;
			if (identityCap !== null) {
				const mine = [...reservations.values()].filter((r) => r.day === day && r.userId === userId).length;
				if (mine >= identityCap) return { approved: false, reason: anonymous ? "guest" : "identity" };
			}
			if (
				used.globalDay + reservation > globalDailyMicros ||
				used.globalMonth + reservation > globalMonthlyMicros ||
				used.userDay + reservation > userDailyMicros ||
				used.userMonth + reservation > userMonthlyMicros
			)
				return { approved: false };
			reservations.set(requestId, { userId, micros: reservation, state: "reserved", day, month });
			const mineAfter = [...reservations.values()].filter((r) => r.day === day && r.userId === userId).length;
			return {
				approved: true, requestId, reservedMicros: reservation,
				remainingGlobalTurns: Math.max(0, dailyTurnCap - turnsToday - 1),
				remainingIdentityTurns: identityCap === null ? null : Math.max(0, identityCap - mineAfter),
			};
		},
		async markUncertain(requestId) {
			const r = reservations.get(requestId);
			if (!r) return false;
			r.state = "uncertain"; // stays committed; never treated as zero
			return true;
		},
		async reconcile(requestId, actualMicros) {
			const r = reservations.get(requestId);
			if (!r || !Number.isSafeInteger(actualMicros) || actualMicros < 0)
				return { reconciled: false, overageMicros: 0, blockNewReservations: true };
			const overageMicros = Math.max(0, actualMicros - r.micros);
			r.micros = Math.max(r.micros, actualMicros);
			r.state = "reconciled";
			return { reconciled: true, overageMicros, blockNewReservations: overageMicros > 0 };
		},
	};
}
