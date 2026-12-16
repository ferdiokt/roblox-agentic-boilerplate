// Read-only release gate check behind scripts/release.mjs. Never writes.
import fs from "node:fs";
import path from "node:path";
import { loadState } from "./pipeline.mjs";

const CRITICAL = /^\s*-\s*\[ \]\s*Critical|\*\*Critical\*\*|^\s*\d+[.)]\s*(\*\*)?Critical/i;
const NOT_RUN = /NOT RUN/i;
const SAVE_EXPLOIT = /saving|exploit/i;

function readIf(file) {
	return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

export function collectPreflight({ root, game }) {
	const blockers = [];
	try {
		const state = loadState(root, game);
		for (const s of state.slices) if (s.status !== "done") blockers.push(`slice ${s.id} is ${s.status}`);
	} catch (e) {
		blockers.push(e.message);
	}

	const testsDir = path.join(root, "tests");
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
		if (lines.some((l) => CRITICAL.test(l))) blockers.push("Critical finding in TEST-REPORT.md");
		if (lines.some((l) => NOT_RUN.test(l) && SAVE_EXPLOIT.test(l))) blockers.push("NOT RUN saving/exploit in TEST-REPORT.md");
	}

	const release = readIf(path.join(root, "design", game, "RELEASE.md"));
	let actions = [];
	if (release === null) blockers.push("missing RELEASE.md");
	else
		actions = release
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter((l) => /^\d+\.\s/.test(l));

	return { ok: blockers.length === 0, blockers, actions };
}
