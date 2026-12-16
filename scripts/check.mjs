#!/usr/bin/env node
// One-command project checks. Usage: node scripts/check.mjs [--quick]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildSteps,
	discoverScriptTests,
	downloadTypes,
	markInstalled,
	missingToolMessage,
	needsInstall,
	needsTypes,
} from "./lib/check-plan.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const profile = process.argv.includes("--quick") ? "quick" : "full";

function run({ cmd, args }) {
	return new Promise((resolve) => {
		let file = cmd === "node" ? process.execPath : cmd;
		let argv = args;
		const viaCmd = process.platform === "win32" && cmd !== "node";
		if (viaCmd) {
			argv = ["/c", cmd, ...args];
			file = process.env.ComSpec || "cmd.exe";
		}
		let out = "";
		let child;
		try {
			child = spawn(file, argv, { cwd: root, shell: false, windowsHide: true });
		} catch (e) {
			resolve({ code: 1, out: String(e), missing: e.code === "ENOENT" });
			return;
		}
		child.stdout.on("data", (d) => (out += d));
		child.stderr.on("data", (d) => (out += d));
		child.on("error", (e) => resolve({ code: 1, out: out + String(e), missing: e.code === "ENOENT" }));
		child.on("close", (code) => {
			// cmd.exe reports an unknown command as 9009 / "is not recognized"
			const missing = viaCmd && (code === 9009 || /is not recognized as an internal or external command/.test(out));
			resolve({ code: code ?? 1, out, missing });
		});
	});
}

async function execute(step) {
	const result = { id: step.id, label: step.label, status: "PASS", out: "" };
	if (step.cache === "install" && !needsInstall(root)) return { ...result, status: "SKIP", out: "up to date\n" };
	if (step.cache === "types" && !needsTypes(root)) return { ...result, status: "SKIP", out: "up to date\n" };
	if (step.kind === "types") {
		try {
			await downloadTypes(root);
		} catch (e) {
			return { ...result, status: "FAIL", out: `${e.message}\n` };
		}
		return result;
	}
	for (const c of step.commands) {
		const r = await run(c);
		result.out += r.out;
		if (r.missing) return { ...result, status: "FAIL", out: `${missingToolMessage(c.cmd)}\n` };
		if (r.code !== 0) return { ...result, status: "FAIL", out: result.out + `exit code ${r.code}\n` };
	}
	if (step.id === "install") markInstalled(root);
	if (step.id === "build") fs.rmSync(path.join(root, "build.rbxl"), { force: true });
	return result;
}

const steps = buildSteps({ profile, root, testFiles: discoverScriptTests(root) });
const results = new Map();
const pending = new Set(steps.map((s) => s.id));
const byId = new Map(steps.map((s) => [s.id, s]));

while (pending.size) {
	const wave = [...pending].filter((id) => byId.get(id).needs.every((n) => !pending.has(n) || !byId.has(n)));
	if (!wave.length) throw new Error("dependency cycle");
	const done = await Promise.all(
		wave.map((id) => {
			const step = byId.get(id);
			const blocked = step.needs.find((n) => results.get(n)?.status === "FAIL");
			return blocked
				? { id, label: step.label, status: "FAIL", out: `blocked: "${blocked}" failed\n` }
				: execute(step);
		}),
	);
	for (const r of done) {
		results.set(r.id, r);
		pending.delete(r.id);
	}
}

let pass = 0;
let skip = 0;
let fail = 0;
for (const s of steps) {
	const r = results.get(s.id);
	console.log(`${r.status} ${s.id} (${s.label})`);
	if (r.status !== "PASS" && r.status !== "SKIP") process.stdout.write(r.out);
	if (r.status === "PASS") pass++;
	else if (r.status === "SKIP") skip++;
	else fail++;
}
console.log(`SUMMARY ${pass} passed, ${skip} skipped, ${fail} failed`);
process.exit(fail ? 1 : 0);
