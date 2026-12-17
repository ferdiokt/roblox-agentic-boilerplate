#!/usr/bin/env node
// Usage: node scripts/repo-map.mjs [--root <dir>] [--stdout]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderRepoMap } from "./lib/repo-map.mjs";

const USAGE = "usage: node scripts/repo-map.mjs [--root <dir>] [--stdout]";
const argv = process.argv.slice(2);
const usage = () => {
	console.error(USAGE);
	process.exit(2);
};

let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let stdout = false;
for (let i = 0; i < argv.length; i++) {
	const a = argv[i];
	if (a === "--stdout") stdout = true;
	else if (a === "--root") {
		if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) usage();
		root = path.resolve(argv[++i]);
	} else usage();
}

const text = renderRepoMap(root);
if (stdout) {
	process.stdout.write(text);
} else {
	fs.writeFileSync(path.join(root, "REPO-MAP.md"), text);
	console.log("wrote REPO-MAP.md");
}
