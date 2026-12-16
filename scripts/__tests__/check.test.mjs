import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	buildSteps,
	discoverScriptTests,
	downloadTypes,
	luauLspVersion,
	markInstalled,
	missingToolMessage,
	needsInstall,
	needsTypes,
} from "../lib/check-plan.mjs";

const ROKIT = (v) => `[tools]\nrojo = "rojo-rbx/rojo@7.7.1"\nluau-lsp = "JohnnyMorganz/luau-lsp@${v}"\n`;

function tmp() {
	return fs.mkdtempSync(path.join(os.tmpdir(), "check-"));
}
const ids = (profile) => buildSteps({ profile, root: ".", testFiles: [] }).map((s) => s.id);
const step = (id) => buildSteps({ profile: "full", root: ".", testFiles: [] }).find((s) => s.id === id);

test("quick profile ids", () => {
	assert.deepEqual(ids("quick"), ["format", "lint", "lune", "script-tests", "skill-index"]);
});
test("full profile ids", () => {
	assert.deepEqual(ids("full"), ["format", "lint", "lune", "script-tests", "skill-index", "install", "types", "typecheck", "build"]);
});
test("typecheck needs install and types", () => {
	assert.ok(step("typecheck").needs.includes("install"));
	assert.ok(step("typecheck").needs.includes("types"));
});
test("build needs install", () => {
	assert.ok(step("build").needs.includes("install"));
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
	assert.equal(needsInstall(root), false); // _Index present
	fs.rmSync(path.join(root, "ServerPackages"), { recursive: true });
	assert.equal(needsInstall(root), true);
	markInstalled(root);
	assert.equal(needsInstall(root), false);
	fs.writeFileSync(path.join(root, "wally.lock"), "b");
	assert.equal(needsInstall(root), true);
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
