#!/usr/bin/env node
// Usage: node scripts/pipeline.mjs <cmd> --game <game> [--root <dir>]
// Exit 1 on a refusal (nothing is written), 2 on bad usage.
import fs from "node:fs";
import path from "node:path";
import {
	STATUSES,
	addSlice,
	blockSlice,
	createState,
	loadState,
	moveSlice,
	nextAction,
	renderStatus,
	setFields,
	saveState,
	startSlice,
	statePath,
	unblockSlice,
} from "./lib/pipeline.mjs";

const USAGE = `usage: node scripts/pipeline.mjs <cmd> --game <game> [--root <dir>]
  init <stage> [--checkpoint <H1|H2|H3>]
  add-slice <id> <name> --files <p1,p2,..>
  start <id> --agent <agentId>
  move <id> <${STATUSES.filter((s) => s !== "pending" && s !== "blocked").join("|")}> [--agent <agentId>]
  block <id> <reason...>
  unblock <id>
  set [--stage <stage>] [--checkpoint <H1|H2|H3>] [--waiting <text>]   (at least one)
  next
  status`;

function usage() {
	console.error(USAGE);
	process.exit(2);
}

const args = process.argv.slice(2);
function flag(name) {
	const i = args.indexOf(name);
	if (i < 0) return null;
	const v = args[i + 1];
	if (v === undefined || v.startsWith("--")) usage();
	args.splice(i, 2);
	return v;
}
const game = flag("--game");
const root = path.resolve(flag("--root") ?? process.cwd());
const files = flag("--files");
const agent = flag("--agent");
const checkpoint = flag("--checkpoint");
const stage = flag("--stage");
const waiting = flag("--waiting");
const [cmd, ...rest] = args;
if (!game || !cmd || args.some((a) => a.startsWith("--"))) usage();

const need = { init: [1, 1], "add-slice": [2, 2], start: [1, 1], move: [2, 2], unblock: [1, 1], set: [0, 0], next: [0, 0], status: [0, 0] };
const [min, max] = Object.hasOwn(need, cmd) ? need[cmd] : cmd === "block" ? [2, Infinity] : usage();
if (rest.length < min || rest.length > max) usage();
if (cmd === "add-slice" && !files) usage();
if (cmd === "start" && !agent) usage();
if (cmd === "set" && stage == null && checkpoint == null && waiting == null) usage();

const dir = path.dirname(statePath(root, game));
function commit(state) {
	saveState(root, game, state);
	fs.writeFileSync(path.join(dir, "STATUS.md"), `${renderStatus(state).join("\n")}\n`);
}

try {
	if (cmd === "init") {
		if (fs.existsSync(statePath(root, game))) throw new Error(`state.json already exists for ${game}`);
		commit(createState(game, rest[0], checkpoint ?? undefined));
	} else {
		const state = loadState(root, game);
		if (cmd === "next") console.log(nextAction(state));
		else if (cmd === "status") console.log(renderStatus(state).join("\n"));
		else {
			if (cmd === "add-slice") {
				addSlice(state, { id: rest[0], name: rest[1], files: files.split(",").map((f) => f.trim()).filter(Boolean) });
			} else if (cmd === "start") startSlice(state, rest[0], agent);
			else if (cmd === "move") moveSlice(state, rest[0], rest[1], agent ?? undefined);
			else if (cmd === "block") blockSlice(state, rest[0], rest.slice(1).join(" "));
			else if (cmd === "set") setFields(state, { stage, nextCheckpoint: checkpoint, waitingOnUser: waiting });
			else unblockSlice(state, rest[0]);
			commit(state);
		}
	}
} catch (e) {
	console.error(e.message);
	process.exit(1);
}
