// Strips boilerplate-maintenance files from a newly initialized game repository.
import fs from "node:fs";
import path from "node:path";

export const TEMPLATE_ONLY_PATHS = [
	"scripts/__tests__",
	"docs",
	"design/reference",
	".github/workflows/skills-update.yml",
];

export function cleanTemplate(root, { dryRun = false } = {}) {
	const removed = [];
	const skipped = [];
	for (const rel of TEMPLATE_ONLY_PATHS) {
		const abs = path.join(root, rel);
		if (fs.existsSync(abs)) {
			if (!dryRun) {
				fs.rmSync(abs, { recursive: true, force: true });
			}
			removed.push(rel);
		} else {
			skipped.push(rel);
		}
	}
	return { removed, skipped };
}
