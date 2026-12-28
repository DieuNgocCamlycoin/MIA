// Public capability status only; never expose configuration, credentials,
// or provider URLs. Reflects the real activation gates against live env:
// ready only when every gate passes, locked otherwise.
import { handleStatus } from "../../../server/intelligence/pages-gateway.mjs";

export function onRequestGet(context) {
	return handleStatus(context.env);
}
export function onRequestPost() {
	return Response.json(
		{ error: "method_not_allowed" },
		{
			status: 405,
			headers: {
				"Cache-Control": "no-store",
				Allow: "GET",
				"X-Request-Id": crypto.randomUUID(),
			},
		},
	);
}
