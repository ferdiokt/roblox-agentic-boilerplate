import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectPreflight } from "../lib/release-preflight.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, "..", "release.mjs");
const TESTING_RUN = path.join(HERE, "..", "..", ".agents", "skills", "testing-run", "SKILL.md");

function fixture({ slices = [{ id: "s1", status: "done" }], report = "# Report\nAll good\n", release = "# Release\n1. Publish privately\n  2. Go public\n", state = true, date = "2026-12-01" } = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "rel-"));
	const d = path.join(root, "design", "g");
	const o = path.join(root, ".orchestration", "g");
	fs.mkdirSync(d, { recursive: true });
	fs.mkdirSync(o, { recursive: true });
	if (state) {
		fs.writeFileSync(
			path.join(o, "state.json"),
			JSON.stringify({ game: "g", stage: "12", nextCheckpoint: "H3", slices, waitingOnUser: "", updatedAt: null }),
		);
	}
	if (report !== null) {
		fs.mkdirSync(path.join(o, "tests", date), { recursive: true });
		fs.writeFileSync(path.join(o, "tests", date, "TEST-REPORT.md"), report);
	}
	if (release !== null) fs.writeFileSync(path.join(d, "RELEASE.md"), release);
	return root;
}
// The report template from the testing-run skill, with the verdict filled in and the example bug row's status set.
function standardReport({ verdict, status }) {
	const text = fs.readFileSync(TESTING_RUN, "utf8").replace(/\r\n/g, "\n");
	const template = /## Report template\n[\s\S]*?```markdown\n([\s\S]*?)\n```/.exec(text)[1];
	assert.match(template, /\| fixed \(round 1\) \|/);
	return template.replace(/Verdict: <[^>\n]*>/, `Verdict: ${verdict}`).replace("| fixed (round 1) |", `| ${status} |`);
}
function snapshot(root) {
	const out = [];
	const walk = (p) => {
		for (const e of fs.readdirSync(p, { withFileTypes: true })) {
			const f = path.join(p, e.name);
			if (e.isDirectory()) walk(f);
			else out.push([f, fs.readFileSync(f, "utf8")]);
		}
	};
	walk(root);
	return JSON.stringify(out.sort());
}
const cli = (root, ...a) => spawnSync(process.execPath, [CLI, "preflight", "g", "--root", root, ...a], { encoding: "utf8" });

test("missing state.json blocks with empty actions", () => {
	const r = collectPreflight({ root: fixture({ state: false, release: null }), game: "g" });
	assert.equal(r.ok, false);
	assert.equal(r.blockers[0], "missing state.json for g");
	assert.deepEqual(r.actions, []);
});
test("qa slice blocks", () => {
	const r = collectPreflight({ root: fixture({ slices: [{ id: "s1", status: "done" }, { id: "s2", status: "qa" }] }), game: "g" });
	assert.deepEqual(r.blockers, ["slice s2 is qa"]);
});
test("Critical line blocks", () => {
	for (const line of ["- [ ] Critical: saves lost", "**Critical** crash", "1. Critical: bad"]) {
		const r = collectPreflight({ root: fixture({ report: `# R\n${line}\n` }), game: "g" });
		assert.deepEqual(r.blockers, ["Critical finding in TEST-REPORT.md"], line);
	}
});
test("standard testing-run report: open Critical bug row and NOT READY verdict block, fixed ones pass", () => {
	const ready = collectPreflight({ root: fixture({ report: standardReport({ verdict: "READY TO PUBLISH", status: "fixed (round 1)" }) }), game: "g" });
	assert.deepEqual(ready.blockers, []);
	const open = collectPreflight({ root: fixture({ report: standardReport({ verdict: "READY TO PUBLISH", status: "open" }) }), game: "g" });
	assert.deepEqual(open.blockers, ["Critical finding in TEST-REPORT.md"]);
	const notReady = collectPreflight({ root: fixture({ report: standardReport({ verdict: "NOT READY: 1 critical", status: "open" }) }), game: "g" });
	assert.deepEqual(notReady.blockers, ["Critical finding in TEST-REPORT.md", "NOT READY verdict in TEST-REPORT.md"]);
	const failed = collectPreflight({ root: fixture({ report: standardReport({ verdict: "MILESTONE FAILED", status: "fixed (round 1)" }) }), game: "g" });
	assert.deepEqual(failed.blockers, ["MILESTONE FAILED verdict in TEST-REPORT.md"]);
});
test("bug table: only a fixed status clears a Critical row; other severities do not block", () => {
	const table = (rows) => `## Bugs (worst first)\n| # | Severity | Area | What happens | Evidence | Status |\n|---|---|---|---|---|---|\n${rows}\n`;
	const blockers = (rows) => collectPreflight({ root: fixture({ report: table(rows) }), game: "g" }).blockers;
	assert.deepEqual(blockers("| 1 | High | Phone | button under notch | p.png | open |"), []);
	assert.deepEqual(blockers("| 1 | **Critical** | Saving | lost on rejoin | diff | Fixed during run |"), []);
	assert.deepEqual(blockers("| 1 | Critical | Saving | lost on rejoin | a \\| b | waived |"), ["Critical finding in TEST-REPORT.md"]);
	assert.deepEqual(blockers("| 1 | Critical | Saving | lost on rejoin | diff | not fixed |"), ["Critical finding in TEST-REPORT.md"]);
});
test("NOT RUN saving/exploit blocks", () => {
	const r = collectPreflight({ root: fixture({ report: "Phase 5 NOT RUN: Exploit suite\n" }), game: "g" });
	assert.deepEqual(r.blockers, ["NOT RUN saving/exploit in TEST-REPORT.md"]);
});
test("NOT RUN devices only does not block", () => {
	const r = collectPreflight({ root: fixture({ report: "Phase 7 NOT RUN: devices\n" }), game: "g" });
	assert.equal(r.ok, true);
	assert.deepEqual(r.blockers, []);
});
test("numbered actions trimmed in order", () => {
	const r = collectPreflight({ root: fixture(), game: "g" });
	assert.deepEqual(r.actions, ["1. Publish privately", "2. Go public"]);
});
test("an Outward actions section is the only action list; repeated numbers block", () => {
	const release = "# Release\n## Launch plan\n1. Soft launch\n## Outward actions\n1. Publish privately\n### Products\n2. Create the VIP pass\n## Rollback plan\n1. Revert\n";
	const r = collectPreflight({ root: fixture({ release }), game: "g" });
	assert.deepEqual(r.blockers, []);
	assert.deepEqual(r.actions, ["1. Publish privately", "2. Create the VIP pass"]);
	const dup = collectPreflight({ root: fixture({ release: "# Release\n## Launch plan\n1. Soft launch\n## Rollback plan\n1. Revert\n" }), game: "g" });
	assert.deepEqual(dup.blockers, ["duplicate action number 1 in RELEASE.md"]);
});
test("reads .orchestration/<game>/tests, not the repo-root tests folder", () => {
	const root = fixture({ report: null });
	fs.mkdirSync(path.join(root, "tests", "2026-12-01"), { recursive: true });
	fs.writeFileSync(path.join(root, "tests", "2026-12-01", "TEST-REPORT.md"), "# Report\nAll good\n");
	assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, ["missing TEST-REPORT.md in tests/<date>"]);
});
test("older date folder without report is ignored when newer has one", () => {
	const root = fixture({ date: "2026-12-10" });
	fs.mkdirSync(path.join(root, ".orchestration", "g", "tests", "2026-11-01"));
	assert.equal(collectPreflight({ root, game: "g" }).ok, true);
	const root2 = fixture({ date: "2026-11-01" });
	fs.mkdirSync(path.join(root2, ".orchestration", "g", "tests", "2026-12-10"));
	assert.deepEqual(collectPreflight({ root: root2, game: "g" }).blockers, ["missing TEST-REPORT.md in tests/2026-12-10"]);
});
test("missing RELEASE.md blocks", () => {
	const r = collectPreflight({ root: fixture({ release: null }), game: "g" });
	assert.deepEqual(r.blockers, ["missing RELEASE.md"]);
});
test("CLI ready prints actions, exit 0", () => {
	const r = cli(fixture());
	assert.equal(r.status, 0);
	assert.equal(r.stdout, "Preflight ok.\n1. Publish privately\n2. Go public\n");
});
test("CLI blocked prints stderr, exit 1", () => {
	const r = cli(fixture({ slices: [{ id: "s1", status: "qa" }] }));
	assert.equal(r.status, 1);
	assert.match(r.stderr, /slice s1 is qa/);
});
test("--json stdout parseable", () => {
	const ok = JSON.parse(cli(fixture(), "--json").stdout);
	assert.equal(ok.ok, true);
	assert.equal(ok.actions.length, 2);
	const bad = cli(fixture({ release: null }), "--json");
	assert.equal(bad.status, 1);
	assert.deepEqual(JSON.parse(bad.stdout).blockers, ["missing RELEASE.md"]);
});
test("filesystem unchanged", () => {
	for (const opts of [{}, { slices: [{ id: "s", status: "qa" }] }, { state: false }]) {
		const root = fixture(opts);
		const before = snapshot(root);
		collectPreflight({ root, game: "g" });
		cli(root);
		cli(root, "--json");
		assert.equal(snapshot(root), before);
	}
});

test("gate.json overrides markdown regexes and validates structured fields", () => {
	const root = fixture({ report: "# Report\n**Critical** prose discussion only.\nVerdict: NOT READY\n" });
	const gateFile = path.join(root, ".orchestration", "g", "tests", "2026-12-01", "gate.json");
	fs.writeFileSync(
		gateFile,
		JSON.stringify({ verdict: "READY TO PUBLISH", openCritical: 0, savingTested: true, exploitsTested: true }),
	);
	const ok = collectPreflight({ root, game: "g" });
	assert.equal(ok.ok, true);
	assert.equal(ok.sources.qa, "gate.json");

	fs.writeFileSync(
		gateFile,
		JSON.stringify({ verdict: "MILESTONE PASSED", openCritical: 2, savingTested: true, exploitsTested: true }),
	);
	assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, ["2 open Critical finding(s) in tests/2026-12-01/gate.json"]);

	for (const verdict of ["NOT READY", "MILESTONE FAILED"]) {
		fs.writeFileSync(gateFile, JSON.stringify({ verdict, openCritical: 0, savingTested: true, exploitsTested: true }));
		assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, [`${verdict} verdict in tests/2026-12-01/gate.json`]);
	}

	fs.writeFileSync(
		gateFile,
		JSON.stringify({ verdict: "READY TO PUBLISH", openCritical: 0, savingTested: false, exploitsTested: true }),
	);
	assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, ["saving/exploit not tested in tests/2026-12-01/gate.json"]);

	fs.writeFileSync(
		gateFile,
		JSON.stringify({ verdict: "READY TO PUBLISH", openCritical: 0, savingTested: true, exploitsTested: false }),
	);
	assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, ["saving/exploit not tested in tests/2026-12-01/gate.json"]);

	fs.writeFileSync(gateFile, "{not json");
	assert.match(collectPreflight({ root, game: "g" }).blockers[0], /^invalid gate\.json in tests\/2026-12-01:/);
});

test("release-actions.json supplies actions and rejects duplicates or invalid schema", () => {
	const root = fixture({ release: "# Release\nIgnored numbered prose.\n1. Ignore\n1. Duplicate\n" });
	const actionsFile = path.join(root, ".orchestration", "g", "release-actions.json");
	fs.writeFileSync(
		actionsFile,
		JSON.stringify({
			actions: [
				{ number: 1, summary: "Publish privately" },
				{ number: 2, summary: "Create VIP pass" },
			],
		}),
	);
	const ok = collectPreflight({ root, game: "g" });
	assert.equal(ok.ok, true);
	assert.equal(ok.sources.release, "release-actions.json");
	assert.deepEqual(ok.actions, ["1. Publish privately", "2. Create VIP pass"]);

	fs.writeFileSync(
		actionsFile,
		JSON.stringify({
			actions: [
				{ number: 1, summary: "Publish privately" },
				{ number: 1, summary: "Go public" },
			],
		}),
	);
	assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, ["duplicate action number 1 in release-actions.json"]);

	fs.writeFileSync(actionsFile, JSON.stringify({ actions: [{ number: 1, summary: "  " }] }));
	assert.match(collectPreflight({ root, game: "g" }).blockers[0], /^invalid release-actions\.json:/);

	fs.writeFileSync(actionsFile, "bad");
	assert.match(collectPreflight({ root, game: "g" }).blockers[0], /^invalid release-actions\.json:/);
});

test("--strict requires gate.json and release-actions.json", () => {
	const root = fixture();
	const missing = collectPreflight({ root, game: "g", strict: true });
	assert.equal(missing.ok, false);
	assert.deepEqual(missing.blockers, ["missing gate.json in tests/2026-12-01", "missing release-actions.json"]);
	assert.deepEqual(missing.sources, { qa: "missing", release: "missing" });

	const cliMissing = cli(root, "--strict", "--json");
	assert.equal(cliMissing.status, 1);
	assert.equal(JSON.parse(cliMissing.stdout).ok, false);

	fs.writeFileSync(
		path.join(root, ".orchestration", "g", "tests", "2026-12-01", "gate.json"),
		JSON.stringify({ verdict: "READY TO PUBLISH", openCritical: 0, savingTested: true, exploitsTested: true }),
	);
	fs.writeFileSync(
		path.join(root, ".orchestration", "g", "release-actions.json"),
		JSON.stringify({ actions: [{ number: 1, summary: "Publish privately" }] }),
	);
	const cliOk = cli(root, "--strict", "--json");
	assert.equal(cliOk.status, 0, cliOk.stderr);
	const parsed = JSON.parse(cliOk.stdout);
	assert.equal(parsed.ok, true);
	assert.deepEqual(parsed.sources, { qa: "gate.json", release: "release-actions.json" });
});

test("default.project.json placeholder ProjectId blocks preflight while a real id passes", () => {
	const root = fixture();
	fs.writeFileSync(
		path.join(root, "default.project.json"),
		JSON.stringify({ name: "roblox-game", tree: { Workspace: { $attributes: { ProjectId: "roblox-game" } } } }),
	);
	assert.deepEqual(collectPreflight({ root, game: "g" }).blockers, [
		'default.project.json still uses placeholder ProjectId "roblox-game"',
	]);

	fs.writeFileSync(
		path.join(root, "default.project.json"),
		JSON.stringify({ name: "tower-heist", tree: { Workspace: { $attributes: { ProjectId: "tower-heist" } } } }),
	);
	assert.equal(collectPreflight({ root, game: "g" }).ok, true);
});
