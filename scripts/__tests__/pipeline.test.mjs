import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
	addSlice,
	blockSlice,
	checkScope,
	createState,
	loadState,
	moveSlice,
	nextAction,
	normalizePath,
	overlappingActive,
	renderStatus,
	saveState,
	startSlice,
	unblockSlice,
} from "../lib/pipeline.mjs";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "pipeline.mjs");

function tmp() {
	return fs.mkdtempSync(path.join(os.tmpdir(), "pipeline-"));
}
function two() {
	const s = createState("g", "build", "H2");
	addSlice(s, { id: "s1", name: "One", files: ["src/a.luau", "src/b.luau"] });
	addSlice(s, { id: "s2", name: "Two", files: ["SRC\\B.luau"] });
	return s;
}
function cli(root, ...args) {
	return spawnSync(process.execPath, [CLI, ...args, "--game", "g", "--root", root], { encoding: "utf8" });
}
function seeded() {
	const root = tmp();
	fs.mkdirSync(path.join(root, ".orchestration", "g"), { recursive: true });
	saveState(root, "g", two(), "2026-01-01T00:00:00.000Z");
	return root;
}
const statePath = (root) => path.join(root, ".orchestration", "g", "state.json");

test("normalizePath lowercases and unifies separators", () => {
	assert.equal(normalizePath("C:\\A\\B.lua"), "c:/a/b.lua");
	assert.equal(normalizePath("Src/Dir/"), "src/dir");
	assert.equal(normalizePath("./src//a.luau"), "src/a.luau");
	assert.equal(normalizePath(".\\src\\x\\..\\a.luau"), "src/a.luau");
	assert.equal(normalizePath("/"), "/");
});

test("overlap sees ./ prefixes, doubled slashes and a folder holding a file", () => {
	const s = createState("g", "build");
	addSlice(s, { id: "dir", name: "Dir", files: ["src/server/Services/"] });
	addSlice(s, { id: "file", name: "File", files: ["./src//shared/a.luau"] });
	startSlice(s, "dir", "a");
	startSlice(s, "file", "b");
	assert.deepEqual(overlappingActive(s, ["src/server/Services/CoinService.luau"]), ["dir"]);
	assert.deepEqual(overlappingActive(s, ["src"]), ["dir", "file"]);
	assert.deepEqual(overlappingActive(s, ["src/shared/a.luau"]), ["file"]);
	assert.deepEqual(overlappingActive(s, ["src/server/ServicesExtra.luau", "src/shared/ab.luau"]), []);
	addSlice(s, { id: "child", name: "Child", files: ["SRC\\Server\\Services\\Coin.luau"] });
	assert.throws(() => startSlice(s, "child", "c"), /^Error: files overlap active slice\(s\): dir$/);
});

test("createState plus addSlice builds two pending slices", () => {
	const s = two();
	assert.deepEqual(s.slices.map((x) => [x.id, x.status, x.previousStatus]), [["s1", "pending", null], ["s2", "pending", null]]);
	assert.equal(s.game, "g");
	assert.equal(s.stage, "build");
});

test("duplicate id throws and leaves state unchanged", () => {
	const s = two();
	const before = JSON.stringify(s);
	assert.throws(() => addSlice(s, { id: "s1", name: "x", files: ["a"] }), /duplicate slice "s1"/);
	assert.equal(JSON.stringify(s), before);
});

test("empty files throws", () => {
	const s = createState("g", "build");
	assert.throws(() => addSlice(s, { id: "s1", name: "x", files: [] }), /slice "s1" has no files/);
	assert.equal(s.slices.length, 0);
});

test("startSlice sets building and owner", () => {
	const s = two();
	startSlice(s, "s1", "gameplay-1");
	assert.equal(s.slices[0].status, "building");
	assert.equal(s.slices[0].ownerAgent, "gameplay-1");
	assert.throws(() => startSlice(s, "s1", "a"), /slice "s1" is building/);
	assert.throws(() => startSlice(s, "nope", "a"), /unknown slice "nope"/);
});

test("overlapping start throws and leaves state and file bytes unchanged", () => {
	const root = seeded();
	const s = loadState(root, "g");
	startSlice(s, "s1", "a");
	const before = JSON.stringify(s);
	const bytes = fs.readFileSync(statePath(root), "utf8");
	assert.throws(() => startSlice(s, "s2", "b"), /files overlap active slice\(s\): s1/);
	assert.equal(JSON.stringify(s), before);
	assert.equal(fs.readFileSync(statePath(root), "utf8"), bytes);
	assert.deepEqual(overlappingActive(s, ["src/B.luau"]), ["s1"]);
});

test("non-overlapping start succeeds and both are active", () => {
	const s = two();
	s.slices[1].files = ["src/c.luau"];
	startSlice(s, "s1", "a");
	startSlice(s, "s2", "b");
	assert.deepEqual(s.slices.map((x) => x.status), ["building", "building"]);
});

test("moveSlice legal and illegal transitions", () => {
	const legal = [
		["building", "review"], ["building", "fix"], ["fix", "review"], ["fix", "qa"],
		["review", "qa"], ["review", "fix"], ["qa", "done"], ["qa", "fix"],
	];
	for (const [from, to] of legal) {
		const s = two();
		s.slices[0].status = from;
		moveSlice(s, "s1", to, "agent-x");
		assert.equal(s.slices[0].status, to);
		assert.equal(s.slices[0].ownerAgent, "agent-x");
	}
	const s = two();
	assert.throws(() => moveSlice(s, "s1", "building"), /illegal transition pending -> building/);
	s.slices[0].status = "building";
	assert.throws(() => moveSlice(s, "s1", "qa"), /illegal transition building -> qa/);
	s.slices[0].status = "done";
	assert.throws(() => moveSlice(s, "s1", "fix"), /illegal transition done -> fix/);
});

test("block and unblock round-trip", () => {
	const s = two();
	startSlice(s, "s1", "a");
	blockSlice(s, "s1", "waiting on asset");
	assert.deepEqual([s.slices[0].status, s.slices[0].previousStatus, s.slices[0].reason], ["blocked", "building", "waiting on asset"]);
	unblockSlice(s, "s1");
	assert.deepEqual([s.slices[0].status, s.slices[0].previousStatus, s.slices[0].reason], ["building", null, null]);
	assert.throws(() => blockSlice(s, "zz", "r"), /unknown slice "zz"/);
	blockSlice(s, "s2", "r");
	s.slices[1].previousStatus = null;
	unblockSlice(s, "s2");
	assert.equal(s.slices[1].status, "pending");
});

test("saveState writes ISO updatedAt", () => {
	const root = tmp();
	const s = createState("g", "build");
	saveState(root, "g", s);
	const j = JSON.parse(fs.readFileSync(statePath(root), "utf8"));
	assert.equal(new Date(j.updatedAt).toISOString(), j.updatedAt);
	assert.ok(fs.readFileSync(statePath(root), "utf8").endsWith("}\n"));
	assert.throws(() => loadState(tmp(), "g"), /missing state.json for g/);
	fs.writeFileSync(statePath(root), "{not json");
	assert.throws(() => loadState(root, "g"), /invalid state.json for g/);
	fs.writeFileSync(statePath(root), "{}");
	assert.throws(() => loadState(root, "g"), /invalid state.json for g/);
});

test("renderStatus prints sections in fixed order", () => {
	const s = two();
	s.slices[0].files = ["x"];
	s.slices[1].files = ["y"];
	startSlice(s, "s1", "gp");
	blockSlice(s, "s2", "no asset");
	s.waitingOnUser = "H2 review";
	const lines = renderStatus(s);
	const keys = lines.map((l) => l.split(":")[0]);
	assert.deepEqual(keys, ["# g status", "Stage", "Active", "Done", "Blocked", "Waiting on the user", "Next"]);
	assert.equal(lines[1], "Stage: build | Next checkpoint: H2");
	assert.equal(lines[2], "Active: s1 building gp");
	assert.equal(lines[3], "Done: none");
	assert.equal(lines[4], "Blocked: s2 no asset");
	assert.equal(lines[5], "Waiting on the user: H2 review");
});

test("nextAction prefers moves, then pending, then blocked, then waiting", () => {
	const s = two();
	s.slices[1].files = ["y"];
	assert.match(nextAction(s), /start s1/);
	startSlice(s, "s1", "a");
	assert.match(nextAction(s), /start s2/);
	moveSlice(s, "s1", "review");
	assert.match(nextAction(s), /s1.*QA/);
	moveSlice(s, "s1", "qa");
	assert.match(nextAction(s), /s1.*reviewer verdict/);
	moveSlice(s, "s1", "done");
	blockSlice(s, "s2", "r");
	assert.match(nextAction(s), /s2.*blocked/);
	unblockSlice(s, "s2");
	startSlice(s, "s2", "b");
	s.waitingOnUser = "";
	moveSlice(s, "s2", "review");
	moveSlice(s, "s2", "qa");
	moveSlice(s, "s2", "done");
	assert.match(nextAction(s), /nothing pending/);
	s.waitingOnUser = "H3 approval";
	assert.match(nextAction(s), /H3 approval/);
});

test("CLI overlapping start exits 1 and leaves state.json identical", () => {
	const root = seeded();
	assert.equal(cli(root, "start", "s1", "--agent", "a").status, 0);
	const bytes = fs.readFileSync(statePath(root));
	const status = fs.readFileSync(path.join(root, ".orchestration", "g", "STATUS.md"));
	const r = cli(root, "start", "s2", "--agent", "b");
	assert.equal(r.status, 1);
	assert.match(r.stderr, /files overlap active slice\(s\): s1/);
	assert.ok(fs.readFileSync(statePath(root)).equals(bytes));
	assert.ok(fs.readFileSync(path.join(root, ".orchestration", "g", "STATUS.md")).equals(status));
});

test("CLI non-overlapping start exits 0 and updates both files", () => {
	const root = tmp();
	assert.equal(cli(root, "init", "build").status, 0);
	assert.equal(cli(root, "add-slice", "s1", "One", "--files", "a,b").status, 0);
	assert.equal(cli(root, "add-slice", "s2", "Two", "--files", "c").status, 0);
	assert.equal(cli(root, "start", "s1", "--agent", "a").status, 0);
	const r = cli(root, "start", "s2", "--agent", "b");
	assert.equal(r.status, 0);
	const s = JSON.parse(fs.readFileSync(statePath(root), "utf8"));
	assert.deepEqual(s.slices.map((x) => x.status), ["building", "building"]);
	assert.match(fs.readFileSync(path.join(root, ".orchestration", "g", "STATUS.md"), "utf8"), /Active: s1 building a; s2 building b/);
	assert.equal(cli(root, "init", "build").status, 1);
	assert.equal(cli(root, "bogus").status, 2);
});

test("CLI next and status print without writing", () => {
	const root = seeded();
	const bytes = fs.readFileSync(statePath(root));
	const n = cli(root, "next");
	assert.equal(n.status, 0);
	assert.match(n.stdout, /start s1/);
	const st = cli(root, "status");
	assert.equal(st.status, 0);
	assert.match(st.stdout, /# g status/);
	assert.ok(fs.readFileSync(statePath(root)).equals(bytes));
	assert.equal(fs.existsSync(path.join(root, ".orchestration", "g", "STATUS.md")), false);
});

test("unblock refuses when restored active slice overlaps another active slice", () => {
	const s = two();
	startSlice(s, "s1", "a");
	blockSlice(s, "s1", "r");
	startSlice(s, "s2", "b");
	const before = JSON.stringify(s);
	assert.throws(() => unblockSlice(s, "s1"), /files overlap active slice\(s\): s2/);
	assert.equal(JSON.stringify(s), before);
});

test("CLI refused unblock exits 1 and leaves state.json identical", () => {
	const root = seeded();
	assert.equal(cli(root, "start", "s1", "--agent", "a").status, 0);
	assert.equal(cli(root, "block", "s1", "waiting", "on", "asset").status, 0);
	assert.equal(cli(root, "start", "s2", "--agent", "b").status, 0);
	const bytes = fs.readFileSync(statePath(root));
	const status = fs.readFileSync(path.join(root, ".orchestration", "g", "STATUS.md"));
	const r = cli(root, "unblock", "s1");
	assert.equal(r.status, 1);
	assert.match(r.stderr, /files overlap active slice\(s\): s2/);
	assert.ok(fs.readFileSync(statePath(root)).equals(bytes));
	assert.ok(fs.readFileSync(path.join(root, ".orchestration", "g", "STATUS.md")).equals(status));
});

test("CLI set updates stage, checkpoint and waiting, and re-renders STATUS.md", () => {
	const root = seeded();
	const r = cli(root, "set", "--stage", "polish", "--checkpoint", "H3", "--waiting", "H3 release approval");
	assert.equal(r.status, 0);
	const s = JSON.parse(fs.readFileSync(statePath(root), "utf8"));
	assert.deepEqual([s.stage, s.nextCheckpoint, s.waitingOnUser], ["polish", "H3", "H3 release approval"]);
	const md = fs.readFileSync(path.join(root, ".orchestration", "g", "STATUS.md"), "utf8");
	assert.match(md, /Stage: polish \| Next checkpoint: H3/);
	assert.match(md, /Waiting on the user: H3 release approval/);
	assert.equal(cli(root, "set", "--waiting", "").status, 0);
	assert.equal(JSON.parse(fs.readFileSync(statePath(root), "utf8")).waitingOnUser, "");
	assert.equal(JSON.parse(fs.readFileSync(statePath(root), "utf8")).stage, "polish");
});

test("CLI set failure paths leave files unchanged", () => {
	const root = seeded();
	const bytes = fs.readFileSync(statePath(root));
	assert.equal(cli(root, "set").status, 2);
	assert.equal(cli(root, "set", "--stage").status, 2);
	assert.ok(fs.readFileSync(statePath(root)).equals(bytes));
	const empty = tmp();
	const r = cli(empty, "set", "--stage", "x");
	assert.equal(r.status, 1);
	assert.match(r.stderr, /missing state.json for g/);
	assert.equal(fs.existsSync(path.join(empty, ".orchestration")), false);
});

test("checkScope allows slice files and design/<game> unless strict, and flags out-of-scope edits", () => {
	const s = createState("g", "build");
	addSlice(s, { id: "s1", name: "Collect", files: ["src/server/Services/CoinService.luau", "src/shared/Kit"] });
	const ok = checkScope(s, "s1", [
		"src/server/Services/CoinService.luau",
		"src/shared/Kit/NewHelper.luau",
		"design/g/features/collect.md",
	]);
	assert.equal(ok.ok, true);
	assert.deepEqual(ok.outOfScope, []);

	const strictFail = checkScope(s, "s1", ["design/g/features/collect.md"], { strict: true });
	assert.equal(strictFail.ok, false);
	assert.deepEqual(strictFail.outOfScope, ["design/g/features/collect.md"]);

	const drift = checkScope(s, "s1", ["src/server/Services/CoinService.luau", "src/server/Services/ShopService.luau", "src/server"]);
	assert.equal(drift.ok, false);
	assert.deepEqual(drift.outOfScope, ["src/server", "src/server/Services/ShopService.luau"]);
});

test("CLI check-scope and atomic dispatch work end-to-end and roll back on error", () => {
	const root = seeded();
	fs.mkdirSync(path.join(root, "team", "agents"), { recursive: true });
	fs.writeFileSync(
		path.join(root, "team", "agents", "gameplay-engineer.md"),
		'---\nname: gameplay-engineer\ndescription: "Build"\nseat: gameplay\naccess: full\nstudio: true\nskills: ["roblox-luau", "roblox-networking"]\n---\n\nBuild.\n',
	);
	fs.mkdirSync(path.join(root, "design", "g"), { recursive: true });
	fs.writeFileSync(
		path.join(root, "design", "g", "TECH-PLAN.md"),
		"# Plan\n\n### Slice 1: One\nFirst slice.\n\nFiles:\n- `src/a.luau`\n- `src/b.luau`\n",
	);

	// Unknown agent refuses atomically: state.json untouched, no .context file created.
	const before = fs.readFileSync(statePath(root));
	const badDispatch = cli(root, "dispatch", "s1", "--agent", "bogus-agent");
	assert.equal(badDispatch.status, 1);
	assert.match(badDispatch.stderr, /unknown agent/);
	assert.ok(fs.readFileSync(statePath(root)).equals(before));
	assert.equal(fs.existsSync(path.join(root, ".context")), false);

	// Valid dispatch starts s1, writes STATUS.md + .context/g/s1.md, and returns JSON with --json.
	const okDispatch = cli(root, "dispatch", "s1", "--agent", "gameplay-engineer", "--json");
	assert.equal(okDispatch.status, 0, okDispatch.stderr);
	const payload = JSON.parse(okDispatch.stdout);
	assert.equal(payload.slice, "s1");
	assert.equal(payload.status, "building");
	assert.equal(payload.ownerAgent, "gameplay-engineer");
	assert.ok(fs.existsSync(path.join(root, payload.contextPack)));
	assert.ok(fs.existsSync(path.join(root, ".orchestration", "g", "STATUS.md")));

	// check-scope via --files flag
	const scopeOk = cli(root, "check-scope", "s1", "--files", "src/a.luau,.orchestration/g/STATUS.md", "--json");
	assert.equal(scopeOk.status, 0, scopeOk.stderr);
	assert.equal(JSON.parse(scopeOk.stdout).ok, true);

	const scopeBad = cli(root, "check-scope", "s1", "--files", "src/a.luau,src/unrelated.luau");
	assert.equal(scopeBad.status, 1);
	assert.match(scopeBad.stderr, /out of scope: src\/unrelated\.luau/);
});
