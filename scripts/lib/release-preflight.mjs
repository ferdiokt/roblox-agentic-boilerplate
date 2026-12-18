// Read-only release gate check behind scripts/release.mjs. Never writes.
import fs from "node:fs";
import path from "node:path";
import { loadState } from "./pipeline.mjs";

const CRITICAL = /^\s*-\s*\[ \]\s*Critical|\*\*Critical\*\*|^\s*\d+[.)]\s*(\*\*)?Critical/i;
const NOT_RUN = /NOT RUN/i;
const SAVE_EXPLOIT = /saving|exploit/i;
// testing-run's Summary line: `1. Verdict: <READY TO PUBLISH | NOT READY: n critical | MILESTONE PASSED | MILESTONE FAILED>.`
const FAILED_VERDICT = /\bVerdict:\s*\**\s*(NOT READY|MILESTONE FAILED)\b/i;
// testing-run's severity scale gives Critical "no waiver", so only a fixed status clears a Critical bug row.
const FIXED = /^\W*fixed\b/;
const HEADING = /^(#{1,6})\s/;
const ACTIONS_HEADING = /^(#{1,6})\s+Outward actions\b/i;

function readIf(file) {
	return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

// Table cells, lowercased, bold removed; `\|` inside a cell is not a separator.
const cells = (line) =>
	line
		.trim()
		.replace(/^\||(?<!\\)\|$/g, "")
		.split(/(?<!\\)\|/)
		.map((c) => c.replace(/\*/g, "").trim().toLowerCase());

// A table with a Severity column (testing-run's bug table) blocks on each Critical row whose Status does not
// start with "fixed"; any other line uses the Critical bullet and numbered patterns.
function hasOpenCritical(lines) {
	let severity = -1;
	let status = -1;
	for (const line of lines) {
		if (!line.trimStart().startsWith("|")) {
			severity = -1;
			status = -1;
			if (CRITICAL.test(line)) return true;
			continue;
		}
		const row = cells(line);
		if (row.includes("severity")) {
			severity = row.indexOf("severity");
			status = row.indexOf("status");
			continue;
		}
		if (severity < 0) {
			if (CRITICAL.test(line)) return true;
		} else if (/^critical\b/.test(row[severity] ?? "") && !(status >= 0 && FIXED.test(row[status] ?? ""))) {
			return true;
		}
	}
	return false;
}

// Numbered lines of the `## Outward actions` section when RELEASE.md has one, else every numbered line.
function actionsOf(release) {
	let lines = release.split(/\r?\n/);
	const start = lines.findIndex((l) => ACTIONS_HEADING.test(l));
	if (start >= 0) {
		const level = ACTIONS_HEADING.exec(lines[start])[1].length;
		const end = lines.findIndex((l, i) => i > start && HEADING.test(l) && HEADING.exec(l)[1].length <= level);
		lines = lines.slice(start + 1, end < 0 ? undefined : end);
	}
	return lines.map((l) => l.trim()).filter((l) => /^\d+\.\s/.test(l));
}

const VALID_GATE_VERDICTS = new Set(["READY TO PUBLISH", "MILESTONE PASSED", "NOT READY", "MILESTONE FAILED"]);

export function collectPreflight({ root, game, strict = false }) {
	const blockers = [];
	try {
		const state = loadState(root, game);
		for (const s of state.slices) if (s.status !== "done") blockers.push(`slice ${s.id} is ${s.status}`);
	} catch (e) {
		blockers.push(e.message);
	}

	const projectFile = path.join(root, "default.project.json");
	if (fs.existsSync(projectFile)) {
		try {
			const proj = JSON.parse(fs.readFileSync(projectFile, "utf8"));
			if (proj?.name === "roblox-game" || proj?.tree?.Workspace?.$attributes?.ProjectId === "roblox-game") {
				blockers.push('default.project.json still uses placeholder ProjectId "roblox-game"');
			}
		} catch {
			blockers.push("invalid default.project.json");
		}
	}

	// testing-run writes .orchestration/<game>/tests/<YYYY-MM-DD>/TEST-REPORT.md; the latest date folder is the report.
	const testsDir = path.join(root, ".orchestration", game, "tests");
	const dates = fs.existsSync(testsDir)
		? fs
				.readdirSync(testsDir, { withFileTypes: true })
				.filter((e) => e.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(e.name))
				.map((e) => e.name)
				.sort()
		: [];
	const latest = dates.at(-1);
	const report = latest ? readIf(path.join(testsDir, latest, "TEST-REPORT.md")) : null;
	if (report === null) blockers.push(`missing TEST-REPORT.md in tests/${latest ?? "<date>"}`);

	const gatePath = latest ? path.join(testsDir, latest, "gate.json") : null;
	let qaSource = "missing";
	if (gatePath && fs.existsSync(gatePath)) {
		qaSource = "gate.json";
		try {
			const g = JSON.parse(fs.readFileSync(gatePath, "utf8"));
			if (!g || typeof g !== "object" || Array.isArray(g)) {
				throw new Error("expected JSON object");
			}
			const verdict = typeof g.verdict === "string" ? g.verdict.trim().toUpperCase() : "";
			if (!VALID_GATE_VERDICTS.has(verdict)) {
				throw new Error("invalid verdict");
			}
			if (!Number.isInteger(g.openCritical) || g.openCritical < 0) {
				throw new Error("openCritical must be a non-negative integer");
			}
			if (typeof g.savingTested !== "boolean" || typeof g.exploitsTested !== "boolean") {
				throw new Error("savingTested and exploitsTested must be booleans");
			}
			if (g.openCritical > 0) blockers.push(`${g.openCritical} open Critical finding(s) in tests/${latest}/gate.json`);
			if (verdict === "NOT READY" || verdict === "MILESTONE FAILED") {
				blockers.push(`${verdict} verdict in tests/${latest}/gate.json`);
			}
			if (!g.savingTested || !g.exploitsTested) blockers.push(`saving/exploit not tested in tests/${latest}/gate.json`);
		} catch (e) {
			blockers.push(`invalid gate.json in tests/${latest}: ${e.message}`);
		}
	} else if (strict) {
		qaSource = "missing";
		blockers.push(`missing gate.json in tests/${latest ?? "<date>"}`);
	} else if (report !== null) {
		qaSource = "TEST-REPORT.md";
		const lines = report.split(/\r?\n/);
		if (hasOpenCritical(lines)) blockers.push("Critical finding in TEST-REPORT.md");
		const verdict = lines.map((l) => FAILED_VERDICT.exec(l)).find(Boolean);
		if (verdict) blockers.push(`${verdict[1].toUpperCase()} verdict in TEST-REPORT.md`);
		if (lines.some((l) => NOT_RUN.test(l) && SAVE_EXPLOIT.test(l))) blockers.push("NOT RUN saving/exploit in TEST-REPORT.md");
	}

	const release = readIf(path.join(root, "design", game, "RELEASE.md"));
	if (release === null) blockers.push("missing RELEASE.md");

	const actionsPath = path.join(root, ".orchestration", game, "release-actions.json");
	let releaseSource = "missing";
	let actions = [];
	if (fs.existsSync(actionsPath)) {
		releaseSource = "release-actions.json";
		try {
			const parsed = JSON.parse(fs.readFileSync(actionsPath, "utf8"));
			if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.actions)) {
				throw new Error("actions must be an array");
			}
			const seen = new Set();
			for (const item of parsed.actions) {
				if (!item || typeof item !== "object" || !Number.isInteger(item.number) || item.number < 1) {
					throw new Error("each action needs a positive integer number");
				}
				if (typeof item.summary !== "string" || item.summary.trim() === "") {
					throw new Error("each action needs a non-empty summary");
				}
				if (seen.has(item.number)) {
					blockers.push(`duplicate action number ${item.number} in release-actions.json`);
					break;
				}
				seen.add(item.number);
				actions.push(`${item.number}. ${item.summary.trim()}`);
			}
		} catch (e) {
			blockers.push(`invalid release-actions.json: ${e.message}`);
		}
	} else if (strict) {
		releaseSource = "missing";
		blockers.push("missing release-actions.json");
	} else if (release !== null) {
		releaseSource = "RELEASE.md";
		actions = actionsOf(release);
		// The user approves actions by number, so a repeated number would make an approval ambiguous.
		const seen = new Set();
		for (const a of actions) {
			const n = Number(/^\d+/.exec(a)[0]);
			if (seen.has(n)) {
				blockers.push(`duplicate action number ${n} in RELEASE.md`);
				break;
			}
			seen.add(n);
		}
	}

	return { ok: blockers.length === 0, blockers, actions, sources: { qa: qaSource, release: releaseSource } };
}
