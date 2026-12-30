// Local activation readiness report. No secret required, no network, and no
// secret value is ever printed (variable names and reason codes only).
//
// Usage:
//   npm run check:activation-readiness            # report; exit 0
//   npm run check:activation-readiness -- --json  # machine-readable report
//   npm run check:activation-readiness -- --require-ready
//                                                 # exit 1 unless every gate PASS
//
// A locked report is the expected, honest state before Owner approval. This
// script never enables anything.
import { readFileSync } from "node:fs";
import { evaluateActivationReadiness } from "./activation.mjs";

const args = new Set(process.argv.slice(2));

// Only MIA_/ANGEL_AI_/VITE_ names are relevant; values stay in memory and are
// never printed.
const env = {};
for (const [name, value] of Object.entries(process.env)) {
	if (
		name.startsWith("MIA_") ||
		name.startsWith("ANGEL_AI_") ||
		name.startsWith("VITE_")
	)
		env[name] = value;
}

// Code-state checks the pure validator cannot see: the public endpoint must
// still be locked in this checkout.
function repoGate(id, path, needles) {
	try {
		const text = readFileSync(path, "utf8");
		return needles.every((n) => text.includes(n))
			? { id, status: "PASS", reason: "locked_in_code" }
			: { id, status: "BLOCKED", reason: "endpoint_not_locked_in_code" };
	} catch {
		return { id, status: "BLOCKED", reason: "endpoint_file_unreadable" };
	}
}

const report = evaluateActivationReadiness(env, {});
report.gates.push(
	repoGate("public_chat_endpoint_locked", "functions/api/intelligence/chat.js", [
		"activation_pending",
		"503",
	]),
	repoGate(
		"public_status_endpoint_locked",
		"functions/api/intelligence/status.js",
		['cloud:"locked"', "activation_pending"],
	),
);
report.summary = {
	pass: report.gates.filter((g) => g.status === "PASS").length,
	missing: report.gates.filter((g) => g.status === "MISSING").length,
	blocked: report.gates.filter((g) => g.status === "BLOCKED").length,
	total: report.gates.length,
};
report.ready = report.gates.every((g) => g.status === "PASS");
report.mode = report.ready ? "ready_for_controlled_pilot" : "locked";

if (args.has("--json")) {
	console.log(JSON.stringify(report, null, 2));
} else {
	console.log("MIA activation readiness (local, no secrets shown)");
	console.log(
		`mode=${report.mode} pass=${report.summary.pass} missing=${report.summary.missing} blocked=${report.summary.blocked} total=${report.summary.total}`,
	);
	for (const g of report.gates)
		console.log(`${g.status.padEnd(7)} ${g.id} (${g.reason})`);
	console.log(
		report.ready
			? "All gates PASS. Controlled pilot may proceed only with Owner approval."
			: "NOT READY. Public endpoint must remain locked (503 activation_pending).",
	);
}

if (args.has("--require-ready") && !report.ready) process.exit(1);
