// Anti-bloat doc audit: blocks tracked plans/archives/screenshots, unlinked docs/skills,
// oversized/drifted skill descriptions, and legacy living-plan prose instructions.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { checkSkillOverrides } from "./skill-slim.mjs";

const BLOCKED_PATH_RULES = [
	{
		rule: "no-tracked-living-plan",
		test: (f) => /(^|\/)(progress|HANDOFF|STATUS|DECISIONS)\.md$/.test(f),
		reason: "living orchestration/progress markdown must live in gitignored .orchestration/<game>/, not git",
	},
	{
		rule: "no-tracked-runtime-state",
		test: (f) => /^design\/[^/]+\/(state\.json|release-actions\.json|tests\/|audit\/|screenshots\/|perf\/|liveops\/)/.test(f),
		reason: "runtime orchestration artifacts belong in gitignored .orchestration/<game>/",
	},
	{
		rule: "no-tracked-archives",
		test: (f) => /^(archive|archives|plans|scratch)\//.test(f),
		reason: "dead plans/archives belong in git history, not committed folders",
	},
	{
		rule: "no-tracked-orchestration-dir",
		test: (f) => /^\.orchestration\//.test(f),
		reason: ".orchestration/ is runtime state and must never be tracked",
	},
	{
		rule: "no-committed-media",
		test: (f) => /^design\/.*\.(png|jpe?g|gif|webp|bmp|mp4|webm)$/i.test(f),
		reason: "screenshots and video captures belong in gitignored .orchestration/<game>/tests/, not git",
	},
];

const ENTRYPOINT_DOCS = new Set(["README.md", "AGENTS.md", "AGENT-RULES.md"]);

const matchesPattern = (skill, pat) => {
	const re = new RegExp(`^${String(pat).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
	return re.test(skill);
};

function listRepoFiles(root) {
	if (fs.existsSync(path.join(root, ".git"))) {
		try {
			const out = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" });
			return out.split(/\r?\n/).filter(Boolean).sort();
		} catch {
			// Fall back to filesystem walk if git ls-files fails on a test fixture.
		}
	}
	const out = [];
	const skip = new Set([".git", ".orchestration", ".context", "node_modules", "ServerPackages", ".cache"]);
	const walk = (dir) => {
		for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
			if (skip.has(e.name)) continue;
			const abs = path.join(dir, e.name);
			if (e.isDirectory()) walk(abs);
			else out.push(path.relative(root, abs).replaceAll("\\", "/"));
		}
	};
	walk(root);
	return out.sort();
}

function readIf(abs) {
	return fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
}

function loadAgentSkillPatterns(root) {
	const patterns = [];
	const agentsDir = path.join(root, "team", "agents");
	if (!fs.existsSync(agentsDir)) return patterns;
	for (const f of fs.readdirSync(agentsDir).filter((x) => x.endsWith(".md")).sort()) {
		const text = fs.readFileSync(path.join(agentsDir, f), "utf8").replace(/\r\n/g, "\n");
		const m = /^---\n([\s\S]*?)\n---/.exec(text);
		if (!m) continue;
		for (const line of m[1].split("\n")) {
			const c = line.indexOf(":");
			if (c < 0) continue;
			if (line.slice(0, c).trim() === "skills") {
				try {
					const parsed = JSON.parse(line.slice(c + 1).trim());
					if (Array.isArray(parsed)) patterns.push(...parsed);
				} catch {
					// Handled by validate-handoffs.
				}
			}
		}
	}
	return patterns;
}

export function auditDocs(root) {
	const violations = [];
	const tracked = listRepoFiles(root);

	// 1. Blocked tracked paths
	for (const file of tracked) {
		for (const rule of BLOCKED_PATH_RULES) {
			if (rule.test(file)) {
				violations.push({ file, rule: rule.rule, message: rule.reason });
			}
		}
	}

	// Build router corpus from AGENTS.md, AGENT-RULES.md, team/PRODUCER-REF.md, README.md, and team/agents/*.md
	const routerPaths = ["AGENTS.md", "AGENT-RULES.md", "team/PRODUCER-REF.md", "README.md"];
	const agentPaths = fs.existsSync(path.join(root, "team", "agents"))
		? fs
				.readdirSync(path.join(root, "team", "agents"))
				.filter((f) => f.endsWith(".md"))
				.sort()
				.map((f) => `team/agents/${f}`)
		: [];
	const linkCorpus = [...routerPaths, ...agentPaths]
		.map((rel) => readIf(path.join(root, rel)))
		.join("\n");
	const routerOnlyCorpus = ["AGENTS.md", "AGENT-RULES.md", "team/PRODUCER-REF.md"]
		.map((rel) => readIf(path.join(root, rel)))
		.join("\n");

	// 2. Unlinked skills
	const skillsDir = path.join(root, ".agents", "skills");
	if (fs.existsSync(skillsDir)) {
		const patterns = loadAgentSkillPatterns(root);
		const skillNames = fs
			.readdirSync(skillsDir, { withFileTypes: true })
			.filter((e) => e.isDirectory() && fs.existsSync(path.join(skillsDir, e.name, "SKILL.md")))
			.map((e) => e.name)
			.sort();
		for (const name of skillNames) {
			const assigned = patterns.some((p) => matchesPattern(name, p));
			const mentionedInRouter = new RegExp(`(?<![A-Za-z0-9_-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_-])`).test(
				routerOnlyCorpus,
			);
			if (!assigned && !mentionedInRouter) {
				violations.push({
					file: `.agents/skills/${name}/SKILL.md`,
					rule: "unlinked-skill",
					message: `skill "${name}" is neither assigned in team/agents/*.md nor referenced in any router`,
				});
			}
		}
	}

	// 3. Unlinked surviving docs (outside .agents/skills/, third_party/, and vendor/)
	const mdFiles = tracked.filter(
		(f) =>
			f.endsWith(".md") &&
			!f.startsWith(".agents/skills/") &&
			!f.startsWith("third_party/") &&
			!f.startsWith("vendor/") &&
			!ENTRYPOINT_DOCS.has(f),
	);
	for (const rel of mdFiles) {
		const base = path.basename(rel);
		const stem = base.slice(0, -3);
		let linked = false;
		if (rel.startsWith("team/agents/")) {
			// Role prompts are linked if either team/agents/*.md, the exact path, or the role name appears in routers/PRODUCER-REF.
			linked =
				linkCorpus.includes("team/agents/*.md") ||
				linkCorpus.includes(rel) ||
				linkCorpus.includes(`\`${stem}\``);
		} else {
			linked = linkCorpus.includes(rel) || linkCorpus.includes(base);
		}
		if (!linked) {
			violations.push({
				file: rel,
				rule: "unlinked-doc",
				message: `markdown doc "${rel}" is not linked from any router, README.md, or role prompt`,
			});
		}
	}

	// 4. Skill description budget & override drift
	const overrideRes = checkSkillOverrides(root);
	if (!overrideRes.ok) {
		for (const err of overrideRes.errors) {
			violations.push({
				file: "skills.overrides.json",
				rule: "skill-description-budget",
				message: err,
			});
		}
	}

	// 5. No legacy living-plan instructions in repo-authored docs
	const authoredDocs = [
		"AGENTS.md",
		"AGENT-RULES.md",
		"studio-profile.md",
		"team/PRODUCER-REF.md",
		...agentPaths,
		".agents/skills/verify-game/SKILL.md",
		".agents/skills/roblox-studio-mcp/SKILL.md",
		".agents/skills/measured-tuning/SKILL.md",
	];
	for (const rel of authoredDocs) {
		const abs = path.join(root, rel);
		if (!fs.existsSync(abs)) continue;
		const text = fs.readFileSync(abs, "utf8");
		if (/\b(?:progress\.md|HANDOFF\.md)\b/.test(text)) {
			violations.push({
				file: rel,
				rule: "no-legacy-living-plan-prose",
				message: `authored doc "${rel}" references banned living-plan file (progress.md or HANDOFF.md)`,
			});
		}
	}

	return {
		ok: violations.length === 0,
		violations,
		totalDescriptionBytes: overrideRes.totalDescriptionBytes,
	};
}
