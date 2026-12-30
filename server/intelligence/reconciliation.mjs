// Reservation lifecycle. Pure state machine; persistence lives in the budget store.
// Unknown cost is never treated as zero and a reservation is never released on
// timeout: it stays committed at its reserved amount until evidence reconciles it.
const integer = (x) => Number.isSafeInteger(x) && x >= 0;

export function committedMicros(reservation) {
	if (!reservation || !integer(reservation.reservedMicros) || reservation.reservedMicros === 0)
		throw Error("reservation");
	if (reservation.state === "reconciled") {
		if (!integer(reservation.actualMicros)) throw Error("reservation");
		return Math.max(reservation.reservedMicros, reservation.actualMicros);
	}
	if (reservation.state !== "reserved" && reservation.state !== "uncertain")
		throw Error("reservation");
	return reservation.reservedMicros;
}

export function markUncertain(reservation) {
	committedMicros(reservation);
	if (reservation.state === "reconciled") throw Error("state");
	return { ...reservation, state: "uncertain", actualMicros: null };
}

export function reconcile(reservation, actualMicros) {
	committedMicros(reservation);
	if (reservation.state === "reconciled") throw Error("state");
	if (!integer(actualMicros)) throw Error("actual");
	const overageMicros = Math.max(0, actualMicros - reservation.reservedMicros);
	return {
		reservation: { ...reservation, state: "reconciled", actualMicros },
		overageMicros,
		// Any overage blocks new reservations until the Owner reviews it.
		blockNewReservations: overageMicros > 0,
	};
}
