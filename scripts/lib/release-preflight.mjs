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

export function collectPreflight({ root, game }) {
	const blockers = [];
	try {
		const state = loadState(root, game);
		for (const s of state.slices) if (s.status !== "done") blockers.push(`slice ${s.id} is ${s.status}`);
	} catch (e) {
		blockers.push(e.message);
	}

	// testing-run writes design/<game>/tests/<YYYY-MM-DD>/TEST-REPORT.md; the latest date folder is the report.
	const testsDir = path.join(root, "design", game, "tests");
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
	else {
		const lines = report.split(/\r?\n/);
		if (hasOpenCritical(lines)) blockers.push("Critical finding in TEST-REPORT.md");
		const verdict = lines.map((l) => FAILED_VERDICT.exec(l)).find(Boolean);
		if (verdict) blockers.push(`${verdict[1].toUpperCase()} verdict in TEST-REPORT.md`);
		if (lines.some((l) => NOT_RUN.test(l) && SAVE_EXPLOIT.test(l))) blockers.push("NOT RUN saving/exploit in TEST-REPORT.md");
	}

	const release = readIf(path.join(root, "design", game, "RELEASE.md"));
	let actions = [];
	if (release === null) blockers.push("missing RELEASE.md");
	else {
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

	return { ok: blockers.length === 0, blockers, actions };
}
