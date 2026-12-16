import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const script = join(import.meta.dirname, "..", "harness.mjs");

function makeRoot() {
	const root = mkdtempSync(join(tmpdir(), "harness-"));
	mkdirSync(join(root, "team", "agents"), { recursive: true });
	mkdirSync(join(root, ".agents", "skills"), { recursive: true });
	writeFileSync(
		join(root, "team", "team.json"),
		JSON.stringify({
			seats: { gameplay: { omp: "@default", claude: "inherit" } },
			studioServer: "robloxstudio",
			blindTools: ["capture_screenshot"],
			mcpServers: { robloxstudio: { command: "node", args: ["server.js"] } },
		}),
	);
	writeFileSync(
		join(root, "team", "agents", "sample.md"),
		`---\nname: sample\ndescription: "A sample agent"\nseat: gameplay\naccess: full\nstudio: true\nskills: []\n---\n\nDo the sample work.\n`,
	);
	return root;
}

const run = (root, ...args) => spawnSync(process.execPath, [script, ...args, "--root", root], { encoding: "utf8" });
const listAll = dir => readdirSync(dir, { recursive: true }).sort();

test("--check reports drift without writing, and passes after generation", () => {
	const root = makeRoot();
	try {
		const before = listAll(root);
		const missing = run(root, "--check", "omp");
		assert.equal(missing.status, 1);
		assert.match(missing.stdout, /MISSING.*\.omp[\\/]agents[\\/]sample\.md/);
		assert.deepEqual(listAll(root), before);
		assert.equal(existsSync(join(root, ".harness.json")), false);

		const gen = run(root, "omp");
		assert.equal(gen.status, 0, gen.stderr);
		assert.ok(existsSync(join(root, ".omp", "agents", "sample.md")));
		const state = readFileSync(join(root, ".harness.json"), "utf8");

		const clean = run(root, "--check", "omp");
		assert.equal(clean.status, 0, clean.stdout + clean.stderr);

		const file = join(root, ".omp", "agents", "sample.md");
		appendFileSync(file, "drift\n");
		const edited = readFileSync(file, "utf8");
		const drift = run(root, "--check", "omp");
		assert.equal(drift.status, 1);
		assert.match(drift.stdout, /DIFF.*sample\.md/);
		assert.equal(readFileSync(file, "utf8"), edited);
		assert.equal(readFileSync(join(root, ".harness.json"), "utf8"), state);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
