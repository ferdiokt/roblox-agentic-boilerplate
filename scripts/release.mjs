#!/usr/bin/env node
// Read-only release preflight: node scripts/release.mjs preflight <game> [--root <dir>] [--json] [--strict]
import path from "node:path";
import { collectPreflight } from "./lib/release-preflight.mjs";

const USAGE = "usage: node scripts/release.mjs preflight <game> [--root <dir>] [--json] [--strict]";
const argv = process.argv.slice(2);
const usage = () => {
	console.error(USAGE);
	process.exit(2);
};

if (argv[0] !== "preflight") usage();
let game = null;
let root = process.cwd();
let json = false;
let strict = false;
for (let i = 1; i < argv.length; i++) {
	const a = argv[i];
	if (a === "--json") json = true;
	else if (a === "--strict") strict = true;
	else if (a === "--root") {
		if (argv[i + 1] === undefined) usage();
		root = path.resolve(argv[++i]);
	} else if (a.startsWith("--") || game !== null) usage();
	else game = a;
}
if (!game) usage();

const result = collectPreflight({ root, game, strict });
if (json) console.log(JSON.stringify(result, null, 2));
else if (result.ok) {
	console.log("Preflight ok.");
	for (const a of result.actions) console.log(a);
} else for (const b of result.blockers) console.error(b);
process.exit(result.ok ? 0 : 1);
