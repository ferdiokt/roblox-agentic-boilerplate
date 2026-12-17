#!/usr/bin/env node
// Usage: node scripts/pipeline.mjs <cmd> --game <game> [--root <dir>]
// Exit 1 on a refusal (nothing is written), 2 on bad usage.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildContextPack } from "./lib/context-pack.mjs";
import {
	STATUSES,
	addSlice,
	blockSlice,
	checkScope,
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
  dispatch <id> --agent <role> [--slice <planSlice>] [--out <file>] [--json]
  start <id> --agent <agentId>
  check-scope <id> [--files <p1,p2,..>] [--strict-scope] [--json]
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
function boolFlag(name) {
	const i = args.indexOf(name);
	if (i < 0) return false;
	args.splice(i, 1);
	return true;
}
const game = flag("--game");
const root = path.resolve(flag("--root") ?? process.cwd());
const files = flag("--files");
const agent = flag("--agent");
const checkpoint = flag("--checkpoint");
const stage = flag("--stage");
const waiting = flag("--waiting");
const sliceFlag = flag("--slice");
const outArg = flag("--out");
const strictScope = boolFlag("--strict-scope");
const json = boolFlag("--json");
const [cmd, ...rest] = args;
if (!game || !cmd || args.some((a) => a.startsWith("--"))) usage();

const need = {
	init: [1, 1],
	"add-slice": [2, 2],
	dispatch: [1, 1],
	start: [1, 1],
	"check-scope": [1, 1],
	move: [2, 2],
	unblock: [1, 1],
	set: [0, 0],
	next: [0, 0],
	status: [0, 0],
};
const [min, max] = Object.hasOwn(need, cmd) ? need[cmd] : cmd === "block" ? [2, Infinity] : usage();
if (rest.length < min || rest.length > max) usage();
if (cmd === "add-slice" && !files) usage();
if ((cmd === "start" || cmd === "dispatch") && !agent) usage();
if (cmd === "set" && stage == null && checkpoint == null && waiting == null) usage();

const dir = path.dirname(statePath(root, game));
function commit(state) {
	saveState(root, game, state);
	fs.writeFileSync(path.join(dir, "STATUS.md"), `${renderStatus(state).join("\n")}\n`);
}

function changedFilesFromGit(repoRoot) {
	const res = spawnSync("git", ["status", "--porcelain", "-uall"], { cwd: repoRoot, encoding: "utf8" });
	if (res.status !== 0) throw new Error(`git status failed: ${(res.stderr || res.stdout).trim()}`);
	const out = [];
	for (const line of res.stdout.split(/\r?\n/)) {
		if (!line || line.length < 4) continue;
		let p = line.slice(3).trim();
		if (p.includes(" -> ")) p = p.split(" -> ").at(-1).trim();
		if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
		if (p) out.push(p);
	}
	return out;
}

function buildDispatchContext(state, id) {
	const sliceObj = state.slices.find((s) => s.id === id);
	const candidates = sliceFlag
		? [sliceFlag]
		: [...new Set([id, sliceObj?.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), id.replace(/^s(\d+)$/i, "$1")].filter(Boolean))];
	let lastErr = null;
	for (const candidate of candidates) {
		try {
			return buildContextPack({ root, game, slice: candidate, agent });
		} catch (e) {
			lastErr = e;
			if (!/not found in TECH-PLAN/.test(e.message)) throw e;
		}
	}
	throw lastErr;
}

try {
	if (cmd === "init") {
		if (fs.existsSync(statePath(root, game))) throw new Error(`state.json already exists for ${game}`);
		commit(createState(game, rest[0], checkpoint ?? undefined));
	} else {
		const state = loadState(root, game);
		if (cmd === "next") console.log(nextAction(state));
		else if (cmd === "status") console.log(renderStatus(state).join("\n"));
		else if (cmd === "check-scope") {
			const changed = files ? files.split(",").map((f) => f.trim()).filter(Boolean) : changedFilesFromGit(root);
			const result = checkScope(state, rest[0], changed, { strict: strictScope });
			if (json) console.log(JSON.stringify(result, null, 2));
			else if (result.ok) console.log(`scope ok (${result.inScope.length} file(s))`);
			else for (const f of result.outOfScope) console.error(`out of scope: ${f}`);
			if (!result.ok) process.exit(1);
		} else if (cmd === "dispatch") {
			const id = rest[0];
			startSlice(state, id, agent);
			const packText = buildDispatchContext(state, id);
			const outRel = outArg ?? path.join(".context", game, `${id}.md`);
			const outAbs = path.resolve(root, outRel);
			fs.mkdirSync(path.dirname(outAbs), { recursive: true });
			fs.writeFileSync(outAbs, packText);
			commit(state);
			const relPrinted = path.relative(root, outAbs);
			const sliceObj = state.slices.find((s) => s.id === id);
			if (json) {
				console.log(
					JSON.stringify(
						{ slice: id, status: sliceObj.status, ownerAgent: agent, files: sliceObj.files, contextPack: relPrinted },
						null,
						2,
					),
				);
			} else {
				console.log(relPrinted);
			}
		} else {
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
