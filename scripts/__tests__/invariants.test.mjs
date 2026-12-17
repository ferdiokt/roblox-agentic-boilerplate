import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkInvariants, extractDefinedRemotes, stripCommentsPreserveLines } from "../lib/invariants.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "invariants.mjs");

function makeRoot(files = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "inv-"));
	for (const [rel, text] of Object.entries(files)) {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, text);
	}
	return root;
}

test("stripCommentsPreserveLines handles strings, line comments, and block comments without shifting lines", () => {
	const src = [
		'--!strict',
		'-- wait(1) in comment',
		'local s = "keep -- inside string"',
		'local b = [=[',
		'-- keep inside long string',
		']=]',
		'local c --[[ block',
		'wait(1) inside block ]] = 1',
	].join("\n");
	const stripped = stripCommentsPreserveLines(src);
	assert.equal(stripped.split("\n").length, src.split("\n").length);
	assert.match(stripped, /"keep -- inside string"/);
	assert.match(stripped, /-- keep inside long string/);
	assert.doesNotMatch(stripped, /wait\(1\)/);
});

test("extractDefinedRemotes parses DEFINITIONS keys and ignores comments", () => {
	const src = `--!strict
local DEFINITIONS = {
	-- CommentedOut = "RemoteEvent",
	Buy = "RemoteEvent",
	["AskPrice"] = "RemoteFunction",
	Aim = "UnreliableRemoteEvent",
}
`;
	assert.deepEqual([...extractDefinedRemotes(src)].sort(), ["Aim", "AskPrice", "Buy"]);
});

test("checkInvariants catches all 6 violations and accepts valid/exempted code", () => {
	const badRoot = makeRoot({
		"src/shared/Remotes.luau": `--!strict\nlocal DEFINITIONS = {\n\tBuy = "RemoteEvent",\n}\nreturn {}\n`,
		"src/shared/Kit/Foo.luau": `-- missing strict\nwait(1)\nreturn {}\n`,
		"src/shared/CoinLogic.luau": `--!strict\nreturn {}\n`,
		"src/server/Services/ShopService.luau": [
			"--!strict",
			'local ds = DataStoreService:GetDataStore("X")',
			'Remotes.event("Missing").OnServerEvent:Connect(function() end)',
			"spawn(function() end)",
			"delay(1, function() end)",
			"return {}",
		].join("\n"),
	});
	const res = checkInvariants(badRoot);
	assert.equal(res.ok, false);
	const rules = res.violations.map((v) => v.rule);
	assert.ok(rules.includes("strict-mode"));
	assert.ok(rules.includes("no-legacy-globals"));
	assert.ok(rules.includes("no-raw-datastore"));
	assert.ok(rules.includes("no-raw-remote-handler"));
	assert.ok(rules.includes("known-remote-name"));
	assert.ok(rules.includes("pure-module-spec"));

	const goodRoot = makeRoot({
		"src/shared/Remotes.luau": `--!strict\nlocal DEFINITIONS = {\n\tBuy = "RemoteEvent",\n}\nreturn {}\n`,
		"src/shared/Kit/Foo.luau": `--!strict\ntask.wait(1)\ntask.spawn(function() end)\ntask.delay(1, function() end)\nreturn {}\n`,
		"tests/Kit/Foo.spec.luau": `--!strict\nreturn function() end\n`,
		"src/shared/CoinLogic.luau": `--!strict\nreturn {}\n`,
		"tests/CoinLogic.spec.luau": `--!strict\nreturn function() end\n`,
		"src/server/Services/DataService.luau": `--!strict\nlocal s = DataStoreService:GetDataStore("Live")\nreturn {}\n`,
		"src/server/Services/ShopService.luau": [
			"--!strict",
			"-- remote-handler-exempt: tested via RemoteHandler note",
			'local ds = DataStoreService:GetDataStore("Alt") -- datastore-exempt: audit log',
			'Remotes.event("Buy").OnServerEvent:Connect(function() end)',
			"folder:WaitForChild('X')",
			"return {}",
		].join("\n"),
	});
	assert.deepEqual(checkInvariants(goodRoot), { ok: true, violations: [] });
});

test("CLI invariants returns exit 0 when clean and exit 1 with JSON on violation", () => {
	const clean = makeRoot({ "src/shared/A.luau": "--!strict\nreturn {}\n" });
	const ok = spawnSync(process.execPath, [cli, "--root", clean], { encoding: "utf8" });
	assert.equal(ok.status, 0, ok.stderr);
	assert.match(ok.stdout, /invariants ok/);

	const broken = makeRoot({ "src/shared/A.luau": "return {}\n" });
	const fail = spawnSync(process.execPath, [cli, "--root", broken, "--json"], { encoding: "utf8" });
	assert.equal(fail.status, 1);
	const parsed = JSON.parse(fail.stdout);
	assert.equal(parsed.ok, false);
	assert.equal(parsed.violations[0].rule, "strict-mode");
});
