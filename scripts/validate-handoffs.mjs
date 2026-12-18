#!/usr/bin/env node
// Validate orchestration state, handoffs, team config, and JSON schemas.
// Usage:
//   node scripts/validate-handoffs.mjs [--root <dir>] [--json]
//   node scripts/validate-handoffs.mjs --file <path> --schema <pipeline-state|qa-gate|release-actions|slice-handoff|team> [--root <dir>] [--json]
import path from "node:path";
import { validateJsonFile, validateRepoSchemasAndHandoffs } from "./lib/handoff-schemas.mjs";

const argv = process.argv.slice(2);
const flag = (name) => {
	const i = argv.indexOf(name);
	if (i < 0) return null;
	const v = argv[i + 1];
	if (!v || v.startsWith("--")) {
		console.error(`missing value for ${name}`);
		process.exit(2);
	}
	return v;
};

const root = path.resolve(flag("--root") ?? process.cwd());
const file = flag("--file");
const schema = flag("--schema");
const json = argv.includes("--json");

try {
	if (file || schema) {
		if (!file || !schema) {
			console.error("both --file and --schema are required together");
			process.exit(2);
		}
		const res = validateJsonFile(root, file, schema);
		if (json) console.log(JSON.stringify(res, null, 2));
		else if (res.ok) console.log(`schema ok (${res.file} -> ${res.schema})`);
		else for (const err of res.errors) console.error(`${res.file}: ${err}`);
		process.exit(res.ok ? 0 : 1);
	}

	const res = validateRepoSchemasAndHandoffs(root);
	if (json) console.log(JSON.stringify(res, null, 2));
	else if (res.ok) console.log(`schemas ok (${res.checked} checked)`);
	else {
		for (const f of res.failures) {
			for (const err of f.errors) console.error(`${f.file} (${f.schema}): ${err}`);
		}
	}
	process.exit(res.ok ? 0 : 1);
} catch (e) {
	console.error(e.message);
	process.exit(1);
}
