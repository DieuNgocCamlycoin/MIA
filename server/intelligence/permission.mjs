// Permission checking for the pilot. Fail-closed by construction: only the exact
// pilot account, an allowlisted provider, and an explicit "not revoked" answer
// from the authoritative revocation lookup allow a request through. The real
// Owner Control Center lookup is not integrated yet, so the default denies.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const denyPermission = async () => false;
export function createPilotPermissionChecker({ pilotUserId, isRevoked } = {}) {
	return async ({ userId, provider } = {}) => {
		try {
			if (!uuid.test(pilotUserId ?? "") || userId !== pilotUserId) return false;
			if (!["angel", "independent"].includes(provider)) return false;
			if (typeof isRevoked !== "function") return false;
			return (await isRevoked({ userId, provider })) === false;
		} catch {
			return false;
		}
	};
}
// Public experience: any verified account (UUID) or hashed anonymous
// identity passes; revocation (emergency stop / cloud switch) still binds
// on every check. Only wired when MIA_PUBLIC_EXPERIENCE=true.
export function createPublicPermissionChecker({ isRevoked } = {}) {
	return async ({ userId, provider } = {}) => {
		try {
			if (!uuid.test(userId ?? "") && !/^anon:[a-f0-9]{32}$/.test(userId ?? "")) return false;
			if (!["angel", "independent"].includes(provider)) return false;
			if (typeof isRevoked !== "function") return false;
			return (await isRevoked({ userId, provider })) === false;
		} catch {
			return false;
		}
	};
}
