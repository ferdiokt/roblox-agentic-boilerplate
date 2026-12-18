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
		"--!strict",
		"-- wait(1) in comment",
		'local s = "keep -- inside string"',
		"local b = [=[",
		"-- keep inside long string",
		"]=]",
		"local c --[[ block",
		"wait(1) inside block ]] = 1",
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

test("checkInvariants catches all existing and upgraded violations and accepts valid/exempted code", () => {
	const badRoot = makeRoot({
		"src/shared/Remotes.luau": `--!strict\nlocal DEFINITIONS = {\n\tBuy = "RemoteEvent",\n}\nexport type RemoteName = string\nreturn {}\n`,
		"src/shared/Kit/Foo.luau": `-- missing strict\nwait(1)\nlocal t = tick()\nlocal s = game:GetService("DataStoreService")\nreturn {}\n`,
		"src/shared/CoinLogic.luau": `--!strict\nreturn {}\n`,
		"src/client/Controllers/badName.luau": `--!strict\nlocal ds = game:GetService("DataStoreService")\nreturn {}\n`,
		"src/server/Services/badService.luau": [
			"--!strict",
			'local ds = DataStoreService:GetDataStore("X")',
			'ds:GetAsync("k")',
			'Remotes.event("Missing").OnServerEvent:Connect(function() end)',
			"remoteFunc:InvokeClient(player)",
			"loadstring('bad')",
			"spawn(function() end)",
			"delay(1, function() end)",
			"return {}",
		].join("\n"),
		"src/server/Services/UnvalidatedService.luau": [
			"--!strict",
			"local RemoteHandler = require(game.ReplicatedStorage.Shared.Kit.RemoteHandler)",
			"local h = RemoteHandler.new()",
			'h:register("Buy", {',
			"\trun = function() return true end,",
			"})",
			'Remotes.event("Buy").OnServerEvent:Connect(function(p) h:handle("Buy", p) end)',
			"return {}",
		].join("\n"),
		"tests/Bad.spec.luau": "return function() end\n",
	});
	const res = checkInvariants(badRoot);
	assert.equal(res.ok, false);
	const rules = new Set(res.violations.map((v) => v.rule));
	for (const expected of [
		"strict-mode",
		"no-legacy-globals",
		"no-tick",
		"no-unsafe-globals",
		"no-raw-datastore",
		"no-raw-remote-handler",
		"remote-handler-validation",
		"no-invoke-client",
		"remotes-union-sync",
		"remotes-sentinel",
		"no-client-server-require",
		"no-server-in-shared",
		"known-remote-name",
		"pure-module-spec",
		"service-naming",
		"controller-naming",
	]) {
		assert.ok(rules.has(expected), `expected rule ${expected} in ${[...rules].join(", ")}`);
	}
	assert.ok(res.violations.some((v) => v.file === "tests/Bad.spec.luau" && v.rule === "strict-mode"));

	const goodRoot = makeRoot({
		"src/shared/Remotes.luau": `--!strict\nlocal DEFINITIONS = {\n\tBuy = "RemoteEvent",\n\t-- GENERATED REMOTES (new.mjs inserts here)\n}\nexport type RemoteName = "Buy"\nreturn {}\n`,
		"src/shared/Kit/Foo.luau": `--!strict\n-- ProfileStore mention in comment is fine\ntask.wait(1)\ntask.spawn(function() end)\ntask.delay(1, function() end)\nlocal t = os.clock()\nreturn {}\n`,
		"tests/Kit/Foo.spec.luau": `--!strict\nreturn function() end\n`,
		"src/shared/CoinLogic.luau": `--!strict\nreturn {}\n`,
		"tests/CoinLogic.spec.luau": `--!strict\nreturn function() end\n`,
		"src/client/Controllers/ShopController.luau": `--!strict\nreturn {}\n`,
		"src/server/Services/DataService.luau": `--!strict\nlocal s = DataStoreService:GetDataStore("Live")\nlocal v = s:GetAsync("k")\nreturn {}\n`,
		"src/server/Services/ShopService.luau": [
			"--!strict",
			"local RemoteHandler = require(game.ReplicatedStorage.Shared.Kit.RemoteHandler)",
			'local ds = DataStoreService:GetDataStore("Alt") -- datastore-exempt: audit log',
			"local h = RemoteHandler.new()",
			'h:register("Buy", {',
			"\tvalidate = function() return true end,",
			"\trateLimit = { check = function() return true end },",
			"\trun = function() return true end,",
			"})",
			'Remotes.event("Buy").OnServerEvent:Connect(function(p, ...) h:handle("Buy", p, ...) end)',
			"folder:WaitForChild('X')",
			"return {}",
		].join("\n"),
	});
	assert.deepEqual(checkInvariants(goodRoot), { ok: true, violations: [] });
});

test("no-raw-remote-handler cannot be bypassed by merely referencing RemoteHandler in a comment or unused local", () => {
	const root = makeRoot({
		"src/shared/Remotes.luau": `--!strict\nlocal DEFINITIONS = {\n\tBuy = "RemoteEvent",\n\t-- GENERATED REMOTES (new.mjs inserts here)\n}\nexport type RemoteName = "Buy"\nreturn {}\n`,
		"src/server/Services/BypassService.luau": [
			"--!strict",
			"local RemoteHandler = require(game.ReplicatedStorage.Shared.Kit.RemoteHandler)",
			'Remotes.event("Buy").OnServerEvent:Connect(function() end)',
			"return {}",
		].join("\n"),
	});
	const res = checkInvariants(root);
	assert.equal(res.ok, false);
	assert.equal(res.violations[0].rule, "no-raw-remote-handler");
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
