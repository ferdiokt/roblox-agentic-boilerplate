#!/usr/bin/env node
// Writes .agents/skills/INDEX.md. Usage: node scripts/skill-index.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isIndexStale, renderIndex } from "./lib/skill-index.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = path.join(root, ".agents", "skills");
const indexPath = path.join(skillsDir, "INDEX.md");

if (process.argv.includes("--check")) {
	if (isIndexStale(skillsDir, indexPath)) {
		console.error("skill index is stale: run `node scripts/skill-index.mjs` and commit .agents/skills/INDEX.md");
		process.exit(1);
	}
	console.log("skill index is up to date");
} else {
	fs.writeFileSync(indexPath, renderIndex(skillsDir));
	console.log(`wrote ${path.relative(root, indexPath)}`);
}
