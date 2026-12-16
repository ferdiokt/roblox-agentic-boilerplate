#!/usr/bin/env node
// Usage: node scripts/new.mjs <kind> ... [--root <dir>]
//   service <Name> | controller <Name> | remote <Name> <event|unreliable|func>
//   spec <src/path/Module.luau> | feature <game> <slug> | slice <game> <slug>
// Exit 2 on bad usage, 1 on a refusal (nothing is written on error).
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	createController,
	createFeature,
	createRemote,
	createService,
	createSlice,
	createSpec,
} from "./lib/generators.mjs";

const USAGE = `usage: node scripts/new.mjs <kind> ... [--root <dir>]
  service <Name>
  controller <Name>
  remote <Name> <event|unreliable|func>
  spec <src/path/Module.luau>
  feature <game> <slug>
  slice <game> <slug>`;

const args = process.argv.slice(2);
let rootArg = null;
const ri = args.indexOf("--root");
if (ri >= 0) {
	rootArg = args.splice(ri, 2)[1] ?? null;
	if (!rootArg) {
		console.error(USAGE);
		process.exit(2);
	}
}
const root = path.resolve(rootArg ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));

const kinds = {
	service: [1, createService],
	controller: [1, createController],
	remote: [2, createRemote],
	spec: [1, createSpec],
	feature: [2, createFeature],
	slice: [2, createSlice],
};
const [kind, ...rest] = args;
const entry = Object.hasOwn(kinds, kind ?? "") ? kinds[kind] : null;
if (!entry || rest.length !== entry[0]) {
	console.error(USAGE);
	process.exit(2);
}
try {
	const { created, manual } = entry[1](root, ...rest);
	for (const c of created) console.log(`created ${c}`);
	for (const m of manual) console.log(`note: ${m}`);
} catch (e) {
	console.error(e.message);
	process.exit(1);
}
