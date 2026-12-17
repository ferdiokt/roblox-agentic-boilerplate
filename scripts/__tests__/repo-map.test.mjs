import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { extractModuleExports, renderRepoMap } from "../lib/repo-map.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "repo-map.mjs");

function fixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "repomap-"));
	const put = (rel, text) => {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, text);
	};
	put(
		"src/server/Services/CoinService.luau",
		"--!strict\nlocal CoinService = {}\nfunction CoinService.init() end\nfunction CoinService.start() end\nfunction CoinService._helper() end\nreturn CoinService\n",
	);
	put("src/shared/Remotes.luau", '--!strict\nlocal DEFINITIONS = {\n\tBuy = "RemoteEvent",\n\tAsk = "RemoteFunction",\n}\nreturn {}\n');
	put(
		"src/shared/Kit/Ledger.luau",
		"--!strict\nlocal MAX = 10\nlocal function grant() end\nreturn table.freeze({\n\tMAX = MAX,\n\tgrant = grant,\n})\n",
	);
	put(
		"src/server/DevHooks.luau",
		'--!strict\nlocal DevHooks = {}\nfunction DevHooks.getState() end\nDevHooks.register("setClock", function() end)\nDevHooks.provideState("round", function() return {} end)\nreturn DevHooks\n',
	);
	put("src/server/init.server.luau", "--!strict\n");
	return root;
}

test("extractModuleExports detects module methods and frozen table returns while skipping private names", () => {
	assert.deepEqual(
		extractModuleExports("local M = {}\nfunction M.init() end\nfunction M._priv() end\nreturn M\n", "M"),
		["init"],
	);
	assert.deepEqual(
		extractModuleExports("local x = { nested = 1 }\nreturn table.freeze({\n\tMAX = 1,\n\tgrant = x,\n})\n", "Ledger"),
		["MAX", "grant"],
	);
});

test("renderRepoMap lists services, controllers, remotes, kit, server helpers, and devhooks deterministically", () => {
	const root = fixture();
	const md = renderRepoMap(root);
	assert.match(md, /## Services \(src\/server\/Services\/\)\n\n- `CoinService` \(`init`, `start`\)/);
	assert.doesNotMatch(md, /_helper/);
	assert.match(md, /## Controllers \(src\/client\/Controllers\/\)\n\n- \(none\)/);
	assert.match(md, /## Remotes \(src\/shared\/Remotes\.luau\)\n\n- `Ask` \(RemoteFunction\)\n- `Buy` \(RemoteEvent\)/);
	assert.match(md, /## Kit & Shared\n\n- `src\/shared\/Kit\/Ledger\.luau` \(`MAX`, `grant`\)/);
	assert.match(md, /## Server helpers \(src\/server\/\)\n\n- `DevHooks` \(`getState`\)/);
	assert.doesNotMatch(md, /init\.server/);
	assert.match(md, /## DevHooks\n\n- `round` \(state\)\n- `setClock` \(hook\)/);
	assert.doesNotMatch(md, /\d{4}-\d{2}-\d{2}T/);
	assert.equal(md, renderRepoMap(root));
});

test("CLI writes REPO-MAP.md or prints with --stdout", () => {
	const root = fixture();
	const out = spawnSync(process.execPath, [cli, "--root", root, "--stdout"], { encoding: "utf8" });
	assert.equal(out.status, 0, out.stderr);
	assert.match(out.stdout, /^# Repo map/);

	const write = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
	assert.equal(write.status, 0, write.stderr);
	assert.ok(fs.existsSync(path.join(root, "REPO-MAP.md")));
	assert.equal(fs.readFileSync(path.join(root, "REPO-MAP.md"), "utf8"), out.stdout);
});
