import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildContextPack, extractFiles, extractProves, parseSliceSection } from "../lib/context-pack.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "context.mjs");

const PLAN = `# Tech plan

## Slices

### Slice 1: Collect Coins
Tracer bullet.

Files:
- \`src/server/Services/CoinService.luau\`
- \`src/server/Missing.luau\`

Proves:
- \`design/demo/features/collect.md\`

### Slice 2: Shop
Second.

Files:
- \`src/client/Shop.luau\`
`;

function fixture(plan = PLAN) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-"));
	const put = (p, t) => {
		fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
		fs.writeFileSync(path.join(root, p), t);
	};
	if (plan !== null) put("design/demo/TECH-PLAN.md", plan);
	put("src/server/Services/CoinService.luau", "local CoinService = {}\nreturn CoinService\n");
	put("design/demo/features/collect.md", "# Collect\nWalk over a coin.\n");
	put("design/demo/DECISIONS.md", Array.from({ length: 25 }, (_, i) => `decision-line-${i + 1}`).join("\n") + "\n");
	return root;
}

test("numeric and slug lookups match", () => {
	assert.deepEqual(parseSliceSection(PLAN, "1"), parseSliceSection(PLAN, "collect-coins"));
	assert.match(parseSliceSection(PLAN, "1").body, /Tracer bullet/);
	assert.doesNotMatch(parseSliceSection(PLAN, "1").body, /Second\./);
});

test("pack has body, files, missing marker, feature, last 20 decisions, no timestamp", () => {
	const root = fixture();
	const a = buildContextPack({ root, game: "demo", slice: "1" });
	assert.match(a, /## Rules\n\nRead `AGENT-RULES\.md`[^\n]*`studio-profile\.md`/);
	assert.doesNotMatch(a, /AGENTS\.md/);
	assert.match(a, /Tracer bullet/);
	assert.match(a, /src\/server\/Services\/CoinService\.luau/);
	assert.doesNotMatch(a, /local CoinService/);
	assert.match(a, /src\/server\/Missing\.luau.*\(missing\)/);
	assert.doesNotMatch(a, /CoinService\.luau.*\(missing\)/);
	assert.match(a, /Walk over a coin/);
	assert.doesNotMatch(a, /decision-line-5\b/);
	assert.match(a, /decision-line-6\b/);
	assert.match(a, /decision-line-25\b/);
	assert.doesNotMatch(a, /\d{4}-\d{2}-\d{2}T|\d{2}:\d{2}:\d{2}/);
	assert.equal(a, buildContextPack({ root, game: "demo", slice: "collect-coins" }));
});

test("fallbacks: unwritten feature, missing decisions, blank decision lines kept", () => {
	const root = fixture();
	fs.rmSync(path.join(root, "design/demo/features/collect.md"));
	fs.rmSync(path.join(root, "design/demo/DECISIONS.md"));
	const a = buildContextPack({ root, game: "demo", slice: "1" });
	assert.match(a, /\(not written yet\)/);
	assert.match(a, /## Decisions \(last 20 lines\)\n\n\(none\)/);
	fs.writeFileSync(path.join(root, "design/demo/DECISIONS.md"), "old\n" + "\n".repeat(19) + "new\n");
	const b = buildContextPack({ root, game: "demo", slice: "1" });
	assert.doesNotMatch(b, /\nold\n/);
	assert.match(b, /\nnew\n/);
});

test("errors use exact messages", () => {
	const root = fixture();
	assert.throws(() => buildContextPack({ root, game: "demo", slice: "9" }), /^Error: slice "9" not found in TECH-PLAN$/);
	assert.throws(() => buildContextPack({ root: fixture(null), game: "demo", slice: "1" }), /^Error: missing TECH-PLAN for demo$/);
	assert.throws(() => extractFiles("no list here"), /^Error: slice has no Files: list$/);
	assert.throws(() => extractFiles("Files:\n\nProves:\n- `a.md`"), /slice has no Files: list/);
	assert.deepEqual(extractProves("Files:\n- `a`"), []);
	assert.throws(() => parseSliceSection(PLAN + "\n### Slice 1: Again\nx\n", "1"), /^Error: duplicate slice "1"$/);
});

test("CLI failure exits 1 with no file; success writes it", () => {
	const root = fixture();
	const bad = spawnSync(process.execPath, [cli, "demo", "9", "--root", root], { encoding: "utf8" });
	assert.equal(bad.status, 1);
	assert.match(bad.stderr, /not found in TECH-PLAN/);
	assert.equal(fs.existsSync(path.join(root, ".context")), false);
	const ok = spawnSync(process.execPath, [cli, "demo", "2", "--root", root], { encoding: "utf8" });
	assert.equal(ok.status, 0, ok.stderr);
	const rel = path.join(".context", "demo", "2.md");
	assert.equal(ok.stdout.trim(), rel);
	assert.match(fs.readFileSync(path.join(root, rel), "utf8"), /Shop/);
});
