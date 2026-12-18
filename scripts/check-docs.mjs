#!/usr/bin/env node
// Anti-bloat doc and skill hygiene check. Usage: node scripts/check-docs.mjs [--root <dir>] [--json]
import path from "node:path";
import { auditDocs } from "./lib/doc-audit.mjs";

const argv = process.argv.slice(2);
const rootIdx = argv.indexOf("--root");
const root = rootIdx >= 0 && argv[rootIdx + 1] ? path.resolve(argv[rootIdx + 1]) : path.resolve(import.meta.dirname, "..");
const json = argv.includes("--json");

const res = auditDocs(root);
if (json) {
	console.log(JSON.stringify(res, null, 2));
} else if (res.ok) {
	console.log(`docs ok (skill descriptions ${res.totalDescriptionBytes} B)`);
} else {
	for (const v of res.violations) {
		console.error(`${v.file}: [${v.rule}] ${v.message}`);
	}
}
process.exit(res.ok ? 0 : 1);
