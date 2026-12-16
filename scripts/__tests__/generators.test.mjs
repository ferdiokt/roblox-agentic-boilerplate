import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
	createController,
	createFeature,
	createRemote,
	createService,
	createSlice,
	createSpec,
} from "../lib/generators.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "new.mjs");
const SENTINEL = "-- GENERATED REMOTES (new.mjs inserts here)";

function fixture({ sentinel = true } = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "gen-"));
	const w = (rel, text) => {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	};
	fs.mkdirSync(path.join(root, "src/server/Services"), { recursive: true });
	fs.mkdirSync(path.join(root, "src/client/Controllers"), { recursive: true });
	w(
		"src/shared/Remotes.luau",
		`local DEFINITIONS = {\n\t-- PurchaseItem = "RemoteEvent",\n${sentinel ? `\t${SENTINEL}\n` : ""}}\n`,
	);
	w("src/shared/Kit/RateLimit.luau", "return {}\n");
	w("src/server/DataTemplate.luau", "return {}\n");
	w(".agents/skills/verify-game/feature-template.md", "# <Feature name>\n\nSlice: <n>\n");
	w("design/demo/TECH-PLAN.md", "# Tech plan\n\n## Slices\n");
	return { root, read: (rel) => fs.readFileSync(path.join(root, rel), "utf8"), exists: (rel) => fs.existsSync(path.join(root, rel)) };
}

test("service and controller are strict with init/start", () => {
	const f = fixture();
	const s = createService(f.root, "Coin");
	assert.deepEqual(s.created, ["src/server/Services/CoinService.luau"]);
	const c = createController(f.root, "Shop");
	assert.deepEqual(c.created, ["src/client/Controllers/ShopController.luau"]);
	for (const [rel, n] of [
		["src/server/Services/CoinService.luau", "CoinService"],
		["src/client/Controllers/ShopController.luau", "ShopController"],
	]) {
		const text = f.read(rel);
		assert.match(text, /^--!strict/);
		assert.match(text, new RegExp(`function ${n}\\.init\\(`));
		assert.match(text, new RegExp(`function ${n}\\.start\\(`));
		assert.doesNotMatch(text, /\{\{/);
	}
});

test("re-running service or controller throws and leaves content unchanged", () => {
	const f = fixture();
	createService(f.root, "Coin");
	createController(f.root, "Shop");
	fs.appendFileSync(path.join(f.root, "src/server/Services/CoinService.luau"), "-- edited\n");
	fs.appendFileSync(path.join(f.root, "src/client/Controllers/ShopController.luau"), "-- edited\n");
	assert.throws(() => createService(f.root, "Coin"), /exists/);
	assert.throws(() => createController(f.root, "Shop"), /exists/);
	assert.match(f.read("src/server/Services/CoinService.luau"), /-- edited\n$/);
	assert.match(f.read("src/client/Controllers/ShopController.luau"), /-- edited\n$/);
});

test("remote kinds map to the right classes after the sentinel", () => {
	const f = fixture();
	createRemote(f.root, "Buy", "event");
	createRemote(f.root, "Aim", "unreliable");
	createRemote(f.root, "Ask", "func");
	const text = f.read("src/shared/Remotes.luau");
	assert.match(text, /\tBuy = "RemoteEvent",/);
	assert.match(text, /\tAim = "UnreliableRemoteEvent",/);
	assert.match(text, /\tAsk = "RemoteFunction",/);
	assert.ok(text.indexOf(SENTINEL) < text.indexOf("Ask ="));
	assert.ok(text.indexOf(SENTINEL) < text.indexOf("Buy ="));
});

test("duplicate remote name throws unchanged", () => {
	const f = fixture();
	createRemote(f.root, "Buy", "event");
	const before = f.read("src/shared/Remotes.luau");
	assert.throws(() => createRemote(f.root, "Buy", "func"), /already/);
	assert.equal(f.read("src/shared/Remotes.luau"), before);
});

test("missing sentinel throws unchanged", () => {
	const f = fixture({ sentinel: false });
	const before = f.read("src/shared/Remotes.luau");
	assert.throws(() => createRemote(f.root, "Buy", "event"), /sentinel/);
	assert.equal(f.read("src/shared/Remotes.luau"), before);
});

test("service and controller refuse a name that already has the suffix", () => {
	const f = fixture();
	assert.throws(() => createService(f.root, "CollectService"), /leave out the "Service" suffix/);
	assert.throws(() => createController(f.root, "HudController"), /leave out the "Controller" suffix/);
	assert.deepEqual(fs.readdirSync(path.join(f.root, "src/server/Services")), []);
	assert.deepEqual(fs.readdirSync(path.join(f.root, "src/client/Controllers")), []);
});

test("bad kind or name throws", () => {
	const f = fixture();
	assert.throws(() => createRemote(f.root, "Buy", "stream"), /kind/);
	for (const bad of ["buy", "1Buy", "Bu y", "../X", ""]) {
		assert.throws(() => createRemote(f.root, bad, "event"), /name/);
		assert.throws(() => createService(f.root, bad), /name/);
		assert.throws(() => createController(f.root, bad), /name/);
	}
});

test("spec mirrors dirs and computes the relative require", () => {
	const f = fixture();
	const r = createSpec(f.root, "src/shared/Kit/RateLimit.luau");
	assert.deepEqual(r.created, ["tests/Kit/RateLimit.spec.luau"]);
	assert.match(f.read("tests/Kit/RateLimit.spec.luau"), /require\("\.\.\/\.\.\/src\/shared\/Kit\/RateLimit"\)/);
	createSpec(f.root, "src/server/DataTemplate.luau");
	assert.match(f.read("tests/DataTemplate.spec.luau"), /require\("\.\.\/src\/server\/DataTemplate"\)/);
	assert.throws(() => createSpec(f.root, "src/shared/Kit/RateLimit.luau"), /exists/);
});

test("spec rejects paths outside src and non-luau", () => {
	const f = fixture();
	assert.throws(() => createSpec(f.root, "tests/foo.luau"), /src/);
	assert.throws(() => createSpec(f.root, "src/shared/Remotes.txt"), /\.luau/);
	assert.throws(() => createSpec(f.root, "src/../x.luau"), /src/);
});

test("feature needs the game dir, copies the template, refuses overwrite", () => {
	const f = fixture();
	assert.throws(() => createFeature(f.root, "nope", "buy-item"), /game/);
	const r = createFeature(f.root, "demo", "buy-item");
	assert.deepEqual(r.created, ["design/demo/features/buy-item.md"]);
	const text = f.read("design/demo/features/buy-item.md");
	assert.match(text, /^# Buy Item\n/);
	assert.match(text, /Slice: <n>/);
	assert.throws(() => createFeature(f.root, "demo", "buy-item"), /exists/);
});

test("slice appends Slice 1 then Slice 2", () => {
	const f = fixture();
	createSlice(f.root, "demo", "collect-coins");
	createSlice(f.root, "demo", "shop");
	const text = f.read("design/demo/TECH-PLAN.md");
	assert.match(text, /### Slice 1: Collect Coins\n[\s\S]*Files:[\s\S]*Proves:/);
	assert.match(text, /### Slice 2: Shop\n/);
	assert.ok(text.indexOf("Slice 1") < text.indexOf("Slice 2"));
});

test("duplicate slice slug throws and leaves TECH-PLAN unchanged", () => {
	const f = fixture();
	createSlice(f.root, "demo", "shop");
	const before = f.read("design/demo/TECH-PLAN.md");
	assert.throws(() => createSlice(f.root, "demo", "shop"), /already/);
	assert.equal(f.read("design/demo/TECH-PLAN.md"), before);
});

test("CLI success creates a file; bad name exits 1 with no file", () => {
	const f = fixture();
	const ok = spawnSync("node", [cli, "service", "Coin", "--root", f.root], { encoding: "utf8" });
	assert.equal(ok.status, 0, ok.stderr);
	assert.match(ok.stdout, /CoinService\.luau/);
	assert.ok(f.exists("src/server/Services/CoinService.luau"));
	const bad = spawnSync("node", [cli, "service", "1Bad", "--root", f.root], { encoding: "utf8" });
	assert.equal(bad.status, 1);
	assert.ok(fs.readdirSync(path.join(f.root, "src/server/Services")).length === 1);
	const usage = spawnSync("node", [cli, "bogus", "--root", f.root], { encoding: "utf8" });
	assert.equal(usage.status, 2);
	assert.match(usage.stderr, /<Name>Service\.luau \(the suffix is added/);
});

test("CLI feature and slice accept both <game> <slug> and <slug> --game <game>", () => {
	const f = fixture();
	const run = (...a) => spawnSync(process.execPath, [cli, ...a, "--root", f.root], { encoding: "utf8" });
	assert.equal(run("feature", "collect", "--game", "demo").status, 0);
	assert.ok(f.exists("design/demo/features/collect.md"));
	assert.equal(run("feature", "demo", "shop").status, 0);
	assert.ok(f.exists("design/demo/features/shop.md"));
	assert.equal(run("slice", "collect-coins", "--game", "demo").status, 0);
	assert.equal(run("slice", "demo", "shop").status, 0);
	assert.match(f.read("design/demo/TECH-PLAN.md"), /### Slice 1: Collect Coins\n[\s\S]*### Slice 2: Shop\n/);
	const before = f.read("design/demo/TECH-PLAN.md");
	for (const bad of [
		["feature", "demo", "x", "--game", "demo"],
		["feature", "x", "--game"],
		["service", "Coin", "--game", "demo"],
		["slice", "--game", "demo"],
	]) {
		assert.equal(run(...bad).status, 2, bad.join(" "));
	}
	assert.equal(f.read("design/demo/TECH-PLAN.md"), before);
	assert.ok(!f.exists("design/demo/features/x.md"));
	assert.ok(!f.exists("src/server/Services/CoinService.luau"));
});
