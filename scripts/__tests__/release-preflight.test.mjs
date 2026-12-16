import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectPreflight } from "../lib/release-preflight.mjs";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "release.mjs");

function fixture({ slices = [{ id: "s1", status: "done" }], report = "# Report\nAll good\n", release = "# Release\n1. Publish privately\n  2. Go public\n", state = true, date = "2026-12-01" } = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "rel-"));
	const d = path.join(root, "design", "g");
	fs.mkdirSync(d, { recursive: true });
	if (state) {
		fs.writeFileSync(
			path.join(d, "state.json"),
			JSON.stringify({ game: "g", stage: "12", nextCheckpoint: "H3", slices, waitingOnUser: "", updatedAt: null }),
		);
	}
	if (report !== null) {
		fs.mkdirSync(path.join(root, "tests", date), { recursive: true });
		fs.writeFileSync(path.join(root, "tests", date, "TEST-REPORT.md"), report);
	}
	if (release !== null) fs.writeFileSync(path.join(d, "RELEASE.md"), release);
	return root;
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
test("older date folder without report is ignored when newer has one", () => {
	const root = fixture({ date: "2026-12-10" });
	fs.mkdirSync(path.join(root, "tests", "2026-11-01"));
	assert.equal(collectPreflight({ root, game: "g" }).ok, true);
	const root2 = fixture({ date: "2026-11-01" });
	fs.mkdirSync(path.join(root2, "tests", "2026-12-10"));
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
