import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateJsonFile, validateRepoSchemasAndHandoffs } from "../lib/handoff-schemas.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "validate-handoffs.mjs");
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function setupTmp() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "schemas-"));
	fs.cpSync(path.join(repoRoot, "schemas"), path.join(root, "schemas"), { recursive: true });
	fs.cpSync(path.join(repoRoot, "team"), path.join(root, "team"), { recursive: true });
	return root;
}

test("repo schemas and team config validate cleanly", () => {
	const res = validateRepoSchemasAndHandoffs(repoRoot);
	assert.equal(res.ok, true, JSON.stringify(res.failures));
});

test("validateJsonFile validates slice-handoff, qa-gate, release-actions, and catches invalid payloads", () => {
	const root = setupTmp();
	try {
		const validHandoff = {
			slice: "s1",
			role: "gameplay-engineer",
			status: "needs-review",
			changedFiles: ["src/shared/ShopLogic.luau"],
			checksPassed: ["stylua", "selene", "lune", "invariants"],
			playtests: [{ mode: "lune", result: "pass", evidence: "tests/ShopLogic.spec.luau" }],
			logErrors: 0,
			unverified: ["live Studio playtest"],
		};
		const hp = path.join(root, ".orchestration", "demo", "handoffs", "s1-gameplay-engineer.json");
		fs.mkdirSync(path.dirname(hp), { recursive: true });
		fs.writeFileSync(hp, JSON.stringify(validHandoff));
		assert.equal(validateJsonFile(root, hp, "slice-handoff").ok, true);

		const badHandoff = { ...validHandoff, status: "shipped", extraField: true };
		delete badHandoff.logErrors;
		fs.writeFileSync(hp, JSON.stringify(badHandoff));
		const badRes = validateJsonFile(root, hp, "slice-handoff");
		assert.equal(badRes.ok, false);
		assert.ok(badRes.errors.some((e) => e.includes("logErrors")));
		assert.ok(badRes.errors.some((e) => e.includes("extraField")));
		assert.ok(badRes.errors.some((e) => e.includes("$.status")));

		const dupActions = path.join(root, ".orchestration", "demo", "release-actions.json");
		fs.writeFileSync(dupActions, JSON.stringify({ actions: [{ number: 1, summary: "a" }, { number: 1, summary: "b" }] }));
		const dupRes = validateJsonFile(root, dupActions, "release-actions");
		assert.equal(dupRes.ok, false);
		assert.ok(dupRes.errors.some((e) => e.includes("duplicate action number 1")));

		const driftHandoff = {
			...validHandoff,
			slice: "wrong-slice",
			changedFiles: ["src/shared/ShopLogic.luau", ".orchestration/demo/handoffs/s1-gameplay-engineer.json"],
		};
		fs.writeFileSync(hp, JSON.stringify(driftHandoff));
		const driftRes = validateJsonFile(root, hp, "slice-handoff");
		assert.equal(driftRes.ok, false);
		assert.ok(driftRes.errors.some((e) => e.includes('does not match filename slice "s1"')));
		assert.ok(driftRes.errors.some((e) => e.includes("must not list runtime orchestration state")));

		const runBad = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
		assert.equal(runBad.status, 1);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
