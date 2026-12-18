import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
	buildContextPack,
	extractFiles,
	extractProves,
	extractSkills,
	inferSliceSkills,
	parseSliceSection,
	resolveSliceSkills,
} from "../lib/context-pack.mjs";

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
	put(".orchestration/demo/DECISIONS.md", Array.from({ length: 25 }, (_, i) => `decision-line-${i + 1}`).join("\n") + "\n");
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
	assert.match(a, /## Repo map\n\n### Services \(src\/server\/Services\/\)\n\n- `CoinService`/);
	assert.doesNotMatch(a, /decision-line-5\b/);
	assert.match(a, /decision-line-6\b/);
	assert.match(a, /decision-line-25\b/);
	assert.doesNotMatch(a, /\d{4}-\d{2}-\d{2}T|\d{2}:\d{2}:\d{2}/);
	assert.equal(a, buildContextPack({ root, game: "demo", slice: "collect-coins" }));
});

test("fallbacks: unwritten feature, missing decisions, blank decision lines kept", () => {
	const root = fixture();
	fs.rmSync(path.join(root, "design/demo/features/collect.md"));
	fs.rmSync(path.join(root, ".orchestration/demo/DECISIONS.md"));
	const a = buildContextPack({ root, game: "demo", slice: "1" });
	assert.match(a, /\(not written yet\)/);
	assert.match(a, /## Decisions \(last 20 lines\)\n\n\(none\)/);
	fs.writeFileSync(path.join(root, ".orchestration/demo/DECISIONS.md"), "old\n" + "\n".repeat(19) + "new\n");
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

test("explicit Skills: block overrides inference and preserves architect skills", () => {
	const plan = `# Tech plan

### Slice 1: Combat Round
Combat round loop.

Files:
- \`src/server/Services/RoundService.luau\`
- \`src/shared/Remotes.luau\`

Skills:
- \`roblox-combat-tools\`
- \`roblox-match-flow\`
- \`roblox-networking\`
- \`roblox-security\`
- \`verify-game\`
`;
	const root = fixture(plan);
	const pack = buildContextPack({ root, game: "demo", slice: "1" });
	assert.deepEqual(extractSkills(parseSliceSection(plan, "1").body), [
		"roblox-combat-tools",
		"roblox-match-flow",
		"roblox-networking",
		"roblox-security",
		"verify-game",
	]);
	assert.match(pack, /## Skills\n\n- `roblox-combat-tools`\n- `roblox-match-flow`\n- `roblox-networking`\n- `roblox-security`\n- `verify-game`/);
});

test("inferSliceSkills detects domain skills and caps at 4", () => {
	const skills = inferSliceSkills({
		files: ["src/shared/Remotes.luau", "src/server/Services/DataService.luau", "src/client/Controllers/HudController.luau"],
		body: "Remote save combat round npc camera input vfx analytics monetize",
		proves: ["design/demo/features/all.md"],
	});
	assert.equal(skills.length, 4);
	assert.deepEqual(skills, ["roblox-networking", "roblox-security", "roblox-data", "roblox-ui"]);

	const bare = inferSliceSkills({
		files: ["src/server/Services/PingService.luau"],
		body: "Ping loop.",
		proves: ["design/demo/features/ping.md"],
	});
	assert.deepEqual(bare, ["verify-game", "roblox-luau"]);
});

test("--agent filters inferred skills using team/agents frontmatter including wildcards and errors on unknown agent", () => {
	const plan = `# Tech plan

### Slice 1: Hud Save Remote
Save HUD remote action.

Files:
- \`src/shared/Remotes.luau\`
- \`src/server/Services/DataService.luau\`
- \`src/client/Controllers/HudController.luau\`
`;
	const root = fixture(plan);
	const agentsDir = path.join(root, "team", "agents");
	fs.mkdirSync(agentsDir, { recursive: true });
	fs.writeFileSync(
		path.join(agentsDir, "ui-engineer.md"),
		`---\nname: ui-engineer\ndescription: "UI"\nseat: ui\naccess: full\nstudio: true\nskills: ["roblox-ui*", "de-ai-ui"]\n---\n\nBuild UI.\n`,
	);

	const pack = buildContextPack({ root, game: "demo", slice: "1", agent: "ui-engineer" });
	assert.match(pack, /## Skills\n\n- `roblox-ui`\n\n## Slice contract/);
	assert.doesNotMatch(pack, /roblox-networking|roblox-data/);

	assert.throws(
		() => buildContextPack({ root, game: "demo", slice: "1", agent: "nonexistent" }),
		/unknown agent "nonexistent"/,
	);
	const cliBad = spawnSync(process.execPath, [cli, "demo", "1", "--root", root, "--agent"], { encoding: "utf8" });
	assert.equal(cliBad.status, 1);
	assert.match(cliBad.stderr, /missing value for --agent/);
	const cliOk = spawnSync(process.execPath, [cli, "demo", "1", "--root", root, "--agent", "ui-engineer"], { encoding: "utf8" });
	assert.equal(cliOk.status, 0, cliOk.stderr);
});

test("resolveSliceSkills includes KB size, read mode, and missing marker when .agents/skills exists", () => {
	const root = fixture(`# Tech plan

### Slice 1: Shop Hud
HUD shop.

Files:
- \`src/client/Controllers/ShopController.luau\`

Skills:
- \`small-skill\`
- \`big-skill\`
- \`absent-skill\`
`);
	const mkSkill = (name, size, bodyText) => {
		const dir = path.join(root, ".agents", "skills", name);
		fs.mkdirSync(dir, { recursive: true });
		fs.writeFileSync(path.join(dir, "SKILL.md"), bodyText ?? "a".repeat(size));
	};
	mkSkill("small-skill", 1024);
	const bigHeader = "---\nname: big-skill\n---\n## Overview\nhello\n## Rules\n";
	mkSkill("big-skill", 20480, bigHeader + "a".repeat(20480 - bigHeader.length) + "\n");

	const pack = buildContextPack({ root, game: "demo", slice: "1" });
	assert.match(pack, /- `small-skill` \(`\.agents\/skills\/small-skill\/SKILL\.md`, 1\.0 KB, read whole\)/);
	assert.match(pack, /- `big-skill` \(`\.agents\/skills\/big-skill\/SKILL\.md`, 20\.0 KB, read relevant sections\)/);
	assert.match(pack, /  Sections: Overview \(L4-L5\), Rules \(L6-L7\)/);
	assert.match(pack, /- `absent-skill` \(missing\)/);

	const resolved = resolveSliceSkills({ root, explicitSkills: ["small-skill", "small-skill"] });
	assert.equal(resolved.length, 1);
});
