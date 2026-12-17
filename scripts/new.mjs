#!/usr/bin/env node
// Usage: node scripts/new.mjs <kind> ... [--root <dir>]; run with no arguments for the list of kinds.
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
	createVertical,
} from "./lib/generators.mjs";

const USAGE = `usage: node scripts/new.mjs <kind> ... [--root <dir>]
  service <Name>                      src/server/Services/<Name>Service.luau (the suffix is added: "service Collect")
  controller <Name>                   src/client/Controllers/<Name>Controller.luau (the suffix is added: "controller Hud")
  remote <Name> <event|unreliable|func>   adds the definition to src/shared/Remotes.luau
  spec <src/path/Module.luau>         tests/<path>.spec.luau
  feature <game> <slug>               design/<game>/features/<slug>.md (or: feature <slug> --game <game>)
  slice <game> <slug>                 next "### Slice N" in design/<game>/TECH-PLAN.md (or: slice <slug> --game <game>)
  vertical <Name> [--game <game>]     shared logic + spec + remote + wired service & controller (optional feature/slice)`;

function usage() {
	console.error(USAGE);
	process.exit(2);
}

const args = process.argv.slice(2);
const options = {};
for (const flag of ["--root", "--game"]) {
	const i = args.indexOf(flag);
	if (i < 0) continue;
	const value = args.splice(i, 2)[1];
	if (!value || value.startsWith("--") || args.includes(flag)) usage();
	options[flag] = value;
}
const root = path.resolve(options["--root"] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));

const kinds = {
	service: [1, createService],
	controller: [1, createController],
	remote: [2, createRemote],
	spec: [1, createSpec],
	feature: [2, createFeature],
	slice: [2, createSlice],
	vertical: [1, createVertical],
};
const [kind, ...rest] = args;
const entry = Object.hasOwn(kinds, kind ?? "") ? kinds[kind] : null;
if (!entry) usage();
// feature and slice also take `<slug> --game <game>`; vertical takes optional `--game <game>`; no other kind takes --game.
if (options["--game"] !== undefined) {
	if (kind === "feature" || kind === "slice") rest.unshift(options["--game"]);
	else if (kind === "vertical") rest.push(options["--game"]);
	else usage();
}
const expectedArgs = kind === "vertical" && options["--game"] !== undefined ? 2 : entry[0];
if (rest.length !== expectedArgs) usage();
try {
	const { created, manual } = entry[1](root, ...rest);
	for (const c of created) console.log(`created ${c}`);
	for (const m of manual) console.log(`note: ${m}`);
} catch (e) {
	console.error(e.message);
	process.exit(1);
}
