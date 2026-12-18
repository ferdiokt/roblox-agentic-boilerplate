import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	buildSteps,
	discoverScriptTests,
	downloadTypes,
	formatCheckReport,
	luauLspVersion,
	markInstalled,
	missingToolMessage,
	needsInstall,
	needsTypes,
	runSteps,
	trimFailureOutput,
} from "../lib/check-plan.mjs";

const ROKIT = (v) => `[tools]\nrojo = "rojo-rbx/rojo@7.7.1"\nluau-lsp = "JohnnyMorganz/luau-lsp@${v}"\n`;

function tmp() {
	return fs.mkdtempSync(path.join(os.tmpdir(), "check-"));
}
const ids = (profile) => buildSteps({ profile, root: ".", testFiles: [] }).map((s) => s.id);
const step = (id) => buildSteps({ profile: "full", root: ".", testFiles: [] }).find((s) => s.id === id);

test("quick profile ids", () => {
	assert.deepEqual(ids("quick"), ["format", "lint", "lune", "invariants", "schemas"]);
});
test("full profile ids", () => {
	assert.deepEqual(ids("full"), [
		"format",
		"lint",
		"lune",
		"invariants",
		"schemas",
		"docs",
		"script-tests",
		"skill-index",
		"repo-map",
		"harness",
		"install",
		"types",
		"typecheck",
		"build",
	]);
});
test("harness step skips when .harness.json is absent and runs when present", () => {
	const root = tmp();
	const missing = buildSteps({ profile: "full", root, testFiles: [] }).find((s) => s.id === "harness");
	assert.match(missing.skipReason, /no \.harness\.json/);
	fs.writeFileSync(path.join(root, ".harness.json"), "{}\n");
	const present = buildSteps({ profile: "full", root, testFiles: [] }).find((s) => s.id === "harness");
	assert.equal(present.skipReason, null);
});
test("typecheck needs install and types", () => {
	assert.ok(step("typecheck").needs.includes("install"));
	assert.ok(step("typecheck").needs.includes("types"));
});
test("build needs install", () => {
	assert.ok(step("build").needs.includes("install"));
});
test("script-tests sets skipReason when no test files exist", () => {
	const empty = buildSteps({ profile: "full", root: ".", testFiles: [] }).find((s) => s.id === "script-tests");
	assert.equal(empty.skipReason, "no script tests");
	const nonEmpty = buildSteps({ profile: "full", root: ".", testFiles: ["a.test.mjs"] }).find((s) => s.id === "script-tests");
	assert.equal(nonEmpty.skipReason, null);
});
test("runSteps starts a step when its own needs finish and blocks dependents of a failure", async () => {
	const events = [];
	const steps = [
		{ id: "slow", label: "slow", needs: [] },
		{ id: "dep", label: "dep", needs: [] },
		{ id: "after", label: "after", needs: ["dep", "not-in-profile"] },
		{ id: "broken", label: "broken", needs: [] },
		{ id: "child", label: "child", needs: ["broken"] },
	];
	const results = await runSteps(steps, async (s) => {
		events.push(`start ${s.id}`);
		if (s.id === "slow") await new Promise((resolve) => setTimeout(resolve, 30));
		events.push(`end ${s.id}`);
		return { id: s.id, label: s.label, status: s.id === "broken" ? "FAIL" : "PASS", out: "" };
	});
	assert.deepEqual(results.map((r) => r.id), ["slow", "dep", "after", "broken", "child"]);
	assert.ok(events.indexOf("start after") < events.indexOf("end slow"), events.join(", "));
	assert.ok(!events.includes("start child"));
	assert.deepEqual(results[4], { id: "child", label: "child", status: "FAIL", out: 'blocked: "broken" failed\n' });
	await assert.rejects(
		runSteps([{ id: "a", label: "a", needs: ["b"] }, { id: "b", label: "b", needs: ["a"] }], async () => ({})),
		/dependency cycle/,
	);
});
test("discoverScriptTests sorted, tests only", () => {
	const root = tmp();
	const d = path.join(root, "scripts", "__tests__");
	fs.mkdirSync(d, { recursive: true });
	for (const f of ["b.test.mjs", "a.test.mjs", "helper.mjs", "c.txt"]) fs.writeFileSync(path.join(d, f), "");
	assert.deepEqual(
		discoverScriptTests(root).map((p) => path.basename(p)),
		["a.test.mjs", "b.test.mjs"],
	);
});
test("luauLspVersion", () => {
	assert.equal(luauLspVersion(ROKIT("1.70.1")), "1.70.1");
});
test("install cache", () => {
	const root = tmp();
	fs.writeFileSync(path.join(root, "wally.lock"), "a");
	fs.mkdirSync(path.join(root, "ServerPackages", "_Index"), { recursive: true });
	assert.equal(needsInstall(root), true); // fresh root: lock and _Index, no stamp yet
	markInstalled(root);
	assert.equal(needsInstall(root), false);
	fs.writeFileSync(path.join(root, "wally.lock"), "b");
	assert.equal(needsInstall(root), true); // lock changed while packages stay installed
	markInstalled(root);
	assert.equal(needsInstall(root), false);
	fs.rmSync(path.join(root, "ServerPackages"), { recursive: true });
	assert.equal(needsInstall(root), true); // packages deleted while the stamp still matches
});
test("types cache", async () => {
	const root = tmp();
	fs.writeFileSync(path.join(root, "rokit.toml"), ROKIT("1.70.1"));
	assert.equal(needsTypes(root), true);
	let url;
	await downloadTypes(root, async (u) => {
		url = u;
		return { ok: true, status: 200, text: async () => "declare x" };
	});
	assert.match(url, /raw\.githubusercontent\.com\/JohnnyMorganz\/luau-lsp\/1\.70\.1\/scripts\/globalTypes\.d\.luau/);
	assert.equal(fs.readFileSync(path.join(root, "globalTypes.d.luau"), "utf8"), "declare x");
	assert.equal(needsTypes(root), false);
	fs.writeFileSync(path.join(root, "rokit.toml"), ROKIT("1.71.0"));
	assert.equal(needsTypes(root), true);
});
test("404 throws without stamp", async () => {
	const root = tmp();
	fs.writeFileSync(path.join(root, "rokit.toml"), ROKIT("1.70.1"));
	await assert.rejects(downloadTypes(root, async () => ({ ok: false, status: 404, text: async () => "" })));
	assert.equal(needsTypes(root), true);
	assert.equal(fs.existsSync(path.join(root, ".cache", "check", "types.stamp")), false);
});
test("missingToolMessage", () => {
	const m = missingToolMessage("selene");
	assert.match(m, /missing tool "selene"/);
	assert.match(m, /"rokit install"/);
	assert.match(m, /new terminal/);
});
test("trimFailureOutput strips noise and caps lines", () => {
	const raw = "[INFO] Loading\nCreated sourcemap at sourcemap.json\n[WARN] client does not allow didChangeWatchedFiles\nerr1\nerr2\nerr3\n";
	assert.equal(trimFailureOutput(raw, 2), "err1\nerr2\n... (+1 more lines)");
});
test("formatCheckReport supports compact and json modes", () => {
	const steps = [
		{ id: "format", label: "stylua" },
		{ id: "install", label: "wally install" },
		{ id: "lint", label: "selene" },
	];
	const passRes = [
		{ id: "format", status: "PASS", out: "" },
		{ id: "install", status: "SKIP", out: "up to date\n" },
		{ id: "lint", status: "PASS", out: "" },
	];
	assert.equal(formatCheckReport({ profile: "quick", steps, results: passRes, mode: "compact" }), "PASS quick (2/3 passed, 1 skipped)\n");

	const failRes = [
		{ id: "format", status: "PASS", out: "" },
		{ id: "install", status: "SKIP", out: "" },
		{ id: "lint", status: "FAIL", out: "[INFO] noise\nsrc/a.luau:4: bad\n" },
	];
	const compactFail = formatCheckReport({ profile: "quick", steps, results: failRes, mode: "compact" });
	assert.match(compactFail, /^FAIL quick \(1 passed, 1 skipped, 1 failed\)\nFAIL lint \(selene\)\nsrc\/a\.luau:4: bad\n$/);
	assert.doesNotMatch(compactFail, /PASS format/);

	const parsed = JSON.parse(formatCheckReport({ profile: "quick", steps, results: failRes, mode: "json" }));
	assert.equal(parsed.ok, false);
	assert.deepEqual(parsed.summary, { pass: 1, skip: 1, fail: 1 });
	assert.equal(parsed.steps[2].out, "src/a.luau:4: bad");
	assert.equal("out" in parsed.steps[0], false);
});
