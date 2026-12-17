#!/usr/bin/env node
// Usage: node scripts/invariants.mjs [--root <dir>] [--json]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkInvariants } from "./lib/invariants.mjs";

const USAGE = "usage: node scripts/invariants.mjs [--root <dir>] [--json]";
const argv = process.argv.slice(2);
const usage = () => {
	console.error(USAGE);
	process.exit(2);
};

let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let json = false;
for (let i = 0; i < argv.length; i++) {
	const a = argv[i];
	if (a === "--json") json = true;
	else if (a === "--root") {
		if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) usage();
		root = path.resolve(argv[++i]);
	} else usage();
}

const result = checkInvariants(root);
if (json) {
	console.log(JSON.stringify(result, null, 2));
} else if (result.ok) {
	console.log("invariants ok");
} else {
	for (const v of result.violations) {
		console.error(`${v.file}:${v.line} [${v.rule}] ${v.message}`);
	}
}
process.exit(result.ok ? 0 : 1);
