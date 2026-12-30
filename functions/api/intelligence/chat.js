// MIA Cloud AI chat (controlled Angel AI pilot, Owner-approved
// 2026-12-29). All gates live in server/intelligence/pages-gateway.mjs
// and are re-evaluated from env per request, fail-closed: production
// stays locked because its env never enables the pilot switches.
import { handleChat } from "../../../server/intelligence/pages-gateway.mjs";

export function onRequestPost(context) {
	return handleChat(context.request, context.env);
}
export function onRequestGet() {
	return Response.json(
		{ error: "method_not_allowed" },
		{
			status: 405,
			headers: {
				"Cache-Control": "no-store",
				Allow: "POST",
				"X-Request-Id": crypto.randomUUID(),
			},
		},
	);
}
