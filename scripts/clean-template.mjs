#!/usr/bin/env node
// Usage: node scripts/clean-template.mjs [--root <dir>] [--dry-run]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanTemplate } from "./lib/template-clean.mjs";

const USAGE = "usage: node scripts/clean-template.mjs [--root <dir>] [--dry-run]";
const argv = process.argv.slice(2);
const usage = () => {
	console.error(USAGE);
	process.exit(2);
};

let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let dryRun = false;
for (let i = 0; i < argv.length; i++) {
	const a = argv[i];
	if (a === "--dry-run") dryRun = true;
	else if (a === "--root") {
		if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) usage();
		root = path.resolve(argv[++i]);
	} else usage();
}

const { removed } = cleanTemplate(root, { dryRun });
if (removed.length === 0) {
	console.log("nothing to remove");
} else {
	for (const rel of removed) console.log(`${dryRun ? "would remove" : "removed"} ${rel}`);
}
