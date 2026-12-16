#!/usr/bin/env node
// Usage: node scripts/context.mjs <game> <slice> [--out <file>] [--root <dir>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildContextPack } from "./lib/context-pack.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
	const i = args.indexOf(name);
	if (i < 0) return null;
	return args.splice(i, 2)[1] ?? null;
};
const outArg = flag("--out");
const root = path.resolve(flag("--root") ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const [game, slice] = args;
try {
	if (!game || !slice) throw new Error("usage: node scripts/context.mjs <game> <slice> [--out <file>] [--root <dir>]");
	const text = buildContextPack({ root, game, slice });
	const out = outArg ?? path.join(".context", game, `${slice}.md`);
	const abs = path.resolve(root, out);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, text);
	console.log(path.relative(root, abs));
} catch (e) {
	console.error(e.message);
	process.exit(1);
}
