import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cleanTemplate, TEMPLATE_ONLY_PATHS } from "../lib/template-clean.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "clean-template.mjs");

function fixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "clean-"));
	const write = (rel, text = "x\n") => {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, text);
	};
	write("scripts/__tests__/check.test.mjs");
	write("docs/notes.md");
	write("design/reference/GAME-DESIGN.md");
	write(".github/workflows/skills-update.yml");
	write(".github/workflows/ci.yml");
	write("scripts/check.mjs");
	write("src/server/init.server.luau");
	write("tests/StoreName.spec.luau");
	write("design/.gitkeep", "");
	return { root, exists: (rel) => fs.existsSync(path.join(root, rel)) };
}

test("cleanTemplate dryRun deletes nothing and real run removes only template-only paths", () => {
	const f = fixture();
	const dry = cleanTemplate(f.root, { dryRun: true });
	assert.deepEqual(dry.removed, TEMPLATE_ONLY_PATHS);
	assert.deepEqual(dry.skipped, []);
	for (const rel of TEMPLATE_ONLY_PATHS) assert.ok(f.exists(rel), rel);

	const real = cleanTemplate(f.root);
	assert.deepEqual(real.removed, TEMPLATE_ONLY_PATHS);
	assert.deepEqual(real.skipped, []);
	for (const rel of TEMPLATE_ONLY_PATHS) assert.equal(f.exists(rel), false, rel);

	// Game and workflow files remain untouched.
	for (const keep of [".github/workflows/ci.yml", "scripts/check.mjs", "src/server/init.server.luau", "tests/StoreName.spec.luau", "design/.gitkeep"]) {
		assert.ok(f.exists(keep), keep);
	}

	// Second run is idempotent.
	const second = cleanTemplate(f.root);
	assert.deepEqual(second.removed, []);
	assert.deepEqual(second.skipped, TEMPLATE_ONLY_PATHS);
});

test("CLI clean-template removes template files and prints nothing to remove on repeat", () => {
	const f = fixture();
	const dry = spawnSync(process.execPath, [cli, "--root", f.root, "--dry-run"], { encoding: "utf8" });
	assert.equal(dry.status, 0, dry.stderr);
	assert.match(dry.stdout, /would remove scripts\/__tests__/);
	assert.ok(f.exists("scripts/__tests__/check.test.mjs"));

	const run = spawnSync(process.execPath, [cli, "--root", f.root], { encoding: "utf8" });
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /removed scripts\/__tests__/);
	assert.equal(f.exists("scripts/__tests__"), false);

	const repeat = spawnSync(process.execPath, [cli, "--root", f.root], { encoding: "utf8" });
	assert.equal(repeat.status, 0);
	assert.match(repeat.stdout, /nothing to remove/);

	const bad = spawnSync(process.execPath, [cli, "--unknown"], { encoding: "utf8" });
	assert.equal(bad.status, 2);
});
