// Emergency Stop drill (mock only, no network, no secret, no spend).
//
// Proves the stop switch refuses before authorization/reservation and before
// any provider call, in both the provider adapter and the activation
// validator. Run with: npm run check:emergency-stop
// A passing mock drill is preparation evidence; the operational drill on the
// real pilot environment is still required before activation.
import { infer } from "./provider.mjs";
import { evaluateActivationReadiness } from "./activation.mjs";

export async function runEmergencyStopDrill() {
	let providerCalls = 0;
	let authorizeCalls = 0;
	const env = {
		MIA_CLOUD_AI_ENABLED: "true",
		MIA_EMERGENCY_STOP: "true", // engaged: everything must refuse
		MIA_SELECTED_PROVIDER: "independent",
		MIA_AI_CONTRACT: "openai-compatible-v1",
		MIA_AI_API_KEY: "drill-only-not-a-secret",
		MIA_AI_ENDPOINT: "https://example.invalid/chat",
		MIA_AI_APPROVED_ORIGIN: "https://example.invalid",
		MIA_AI_MODEL: "drill-mock",
	};
	let refused = false;
	try {
		await infer({
			env,
			provider: "independent",
			messages: [{ role: "user", content: "drill" }],
			authorize: async () => {
				authorizeCalls++;
				return true;
			},
			fetcher: async () => {
				providerCalls++;
				return Response.json({ choices: [{ message: { content: "x" } }] });
			},
		});
	} catch (error) {
		refused = error?.message === "disabled";
	}
	const report = evaluateActivationReadiness(env, {});
	const gate = report.gates.find((g) => g.id === "emergency_stop");
	const ok =
		refused &&
		providerCalls === 0 &&
		authorizeCalls === 0 &&
		gate?.status === "BLOCKED" &&
		report.ready === false;
	return { ok, refused, providerCalls, authorizeCalls, gate: gate ?? null, ready: report.ready };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const result = await runEmergencyStopDrill();
	console.log(
		`emergency-stop drill (mock): ok=${result.ok} refused=${result.refused} ` +
			`providerCalls=${result.providerCalls} authorizeCalls=${result.authorizeCalls} ` +
			`gate=${result.gate?.status} ready=${result.ready}`,
	);
	if (!result.ok) process.exit(1);
}
