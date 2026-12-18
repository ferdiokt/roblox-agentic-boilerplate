import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditDocs } from "../lib/doc-audit.mjs";

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-docs.mjs");
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function makeMinimalRepo() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "docaudit-"));
	const put = (rel, txt) => {
		const abs = path.join(root, rel);
		fs.mkdirSync(path.dirname(abs), { recursive: true });
		fs.writeFileSync(abs, txt);
	};
	put("AGENTS.md", "Route to `team/agents/*.md`, `studio-profile.md`, `team/PRODUCER-REF.md`.\n");
	put("AGENT-RULES.md", "Read `studio-profile.md`.\n");
	put("README.md", "Docs.\n");
	put("studio-profile.md", "# Studio profile\n");
	put("team/PRODUCER-REF.md", "# Producer Ref\n");
	put(
		"team/agents/sample.md",
		'---\nname: sample\ndescription: "Sample"\nseat: gameplay\naccess: full\nstudio: true\nskills: ["sample-skill"]\n---\n\nDo work.\n',
	);
	put(
		"skills.overrides.json",
		JSON.stringify({
			maxDescriptionChars: 160,
			maxTotalDescriptionBytes: 500,
			descriptions: { "sample-skill": "Short trigger description." },
		}),
	);
	put(
		".agents/skills/sample-skill/SKILL.md",
		'---\nname: sample-skill\ndescription: "Short trigger description."\n---\n\n# Sample\n',
	);
	return root;
}

test("repo passes auditDocs cleanly", () => {
	const res = auditDocs(repoRoot);
	assert.equal(res.ok, true, JSON.stringify(res.violations, null, 2));
});

test("auditDocs catches blocked plans, unlinked docs, unlinked skills, desc budget drift, and legacy prose", () => {
	const root = makeMinimalRepo();
	try {
		assert.equal(auditDocs(root).ok, true);

		fs.mkdirSync(path.join(root, "design", "demo", "tests", "2026-12-01"), { recursive: true });
		fs.writeFileSync(path.join(root, "design", "demo", "progress.md"), "# Progress\n");
		fs.writeFileSync(path.join(root, "design", "demo", "tests", "2026-12-01", "shot.png"), "x");
		fs.mkdirSync(path.join(root, "docs"), { recursive: true });
		fs.writeFileSync(path.join(root, "docs", "orphan.md"), "# Orphan\n");
		fs.mkdirSync(path.join(root, ".agents", "skills", "orphan-skill"), { recursive: true });
		fs.writeFileSync(
			path.join(root, ".agents", "skills", "orphan-skill", "SKILL.md"),
			'---\nname: orphan-skill\ndescription: "' + "x".repeat(200) + '"\n---\n',
		);
		fs.appendFileSync(path.join(root, "AGENT-RULES.md"), "Keep progress.md current.\n");

		const res = auditDocs(root);
		assert.equal(res.ok, false);
		const rules = new Set(res.violations.map((v) => v.rule));
		for (const expected of [
			"no-tracked-living-plan",
			"no-tracked-runtime-state",
			"no-committed-media",
			"unlinked-doc",
			"unlinked-skill",
			"skill-description-budget",
			"no-legacy-living-plan-prose",
		]) {
			assert.ok(rules.has(expected), `expected ${expected} in ${[...rules].join(", ")}`);
		}

		const runFail = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
		assert.equal(runFail.status, 1);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
