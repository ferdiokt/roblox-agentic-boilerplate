// Pure planning and cache helpers for scripts/check.mjs. Spawns nothing.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const PROFILES = {
	quick: ["format", "lint", "lune", "invariants", "schemas"],
	full: [
		"format",
		"lint",
		"lune",
		"invariants",
		"schemas",
		"docs",
		"script-tests",
		"skill-index",
		"repo-map",
		"harness",
		"install",
		"types",
		"typecheck",
		"build",
	],
};

const cmd = (command, ...args) => ({ cmd: command, args });

export function buildSteps({ profile, root, testFiles }) {
	const hasHarness = fs.existsSync(path.join(root, ".harness.json"));
	const all = {
		format: { label: "stylua", kind: "spawn", commands: [cmd("stylua", "--check", "src", "tests")], needs: [] },
		lint: { label: "selene", kind: "spawn", commands: [cmd("selene", "src")], needs: [] },
		lune: { label: "lune tests", kind: "spawn", commands: [cmd("lune", "run", "test")], needs: [] },
		invariants: {
			label: "invariants",
			kind: "spawn",
			commands: [cmd("node", "scripts/invariants.mjs")],
			needs: [],
		},
		schemas: {
			label: "handoff schemas",
			kind: "spawn",
			commands: [cmd("node", "scripts/validate-handoffs.mjs")],
			needs: [],
		},
		docs: {
			label: "doc hygiene",
			kind: "spawn",
			commands: [cmd("node", "scripts/check-docs.mjs")],
			needs: [],
		},
		"script-tests": {
			label: "node script tests",
			kind: "spawn",
			commands: [cmd("node", "--test", ...testFiles)],
			needs: [],
			skipReason: testFiles.length === 0 ? "no script tests" : null,
		},
		"skill-index": {
			label: "skill index",
			kind: "spawn",
			commands: [cmd("node", "scripts/skill-index.mjs", "--check")],
			needs: [],
		},
		"repo-map": {
			label: "repo map",
			kind: "spawn",
			commands: [cmd("node", "scripts/repo-map.mjs")],
			needs: [],
		},
		harness: {
			label: "harness drift",
			kind: "spawn",
			commands: [cmd("node", "scripts/harness.mjs", "--check")],
			needs: [],
			skipReason: hasHarness ? null : "no .harness.json (run node scripts/harness.mjs)",
		},
		install: {
			label: "wally install",
			kind: "spawn",
			commands: [
				cmd("wally", "install"),
				cmd("rojo", "sourcemap", "default.project.json", "-o", "sourcemap.json"),
				cmd("wally-package-types", "--sourcemap", "sourcemap.json", "Packages/"),
				cmd("wally-package-types", "--sourcemap", "sourcemap.json", "ServerPackages/"),
			],
			needs: [],
			cache: "install",
		},
		types: { label: "globalTypes.d.luau", kind: "types", commands: [], needs: [], cache: "types" },
		typecheck: {
			label: "luau-lsp analyze",
			kind: "spawn",
			commands: [
				cmd("rojo", "sourcemap", "default.project.json", "-o", "sourcemap.json"),
				cmd(
					"luau-lsp",
					"analyze",
					"--platform",
					"roblox",
					"--defs",
					"globalTypes.d.luau",
					"--sourcemap",
					"sourcemap.json",
					"--ignore",
					"**/ServerPackages/**",
					"src",
				),
			],
			needs: ["install", "types"],
		},
		build: { label: "rojo build", kind: "spawn", commands: [cmd("rojo", "build", "-o", "build.rbxl")], needs: ["install"] },
	};
	const wanted = PROFILES[profile];
	if (!wanted) throw new Error(`unknown profile "${profile}"`);
	return wanted.map((id) => ({ id, ...all[id] }));
}

// Runs `execute(step)` for every step. Each step starts as soon as its own needs (those in `steps`) finish; there
// is no wave barrier. A step whose need failed is not executed and fails as blocked. Results keep the step order.
export async function runSteps(steps, execute) {
	const byId = new Map(steps.map((s) => [s.id, s]));
	const started = new Map();
	const start = (id, trail) => {
		if (started.has(id)) return started.get(id);
		if (trail.includes(id)) throw new Error("dependency cycle");
		const step = byId.get(id);
		const needs = step.needs.filter((n) => byId.has(n)).map((n) => start(n, [...trail, id]));
		const promise = Promise.all(needs).then((done) => {
			const blocked = done.find((r) => r.status === "FAIL");
			return blocked
				? { id, label: step.label, status: "FAIL", out: `blocked: "${blocked.id}" failed\n` }
				: execute(step);
		});
		started.set(id, promise);
		return promise;
	};
	return Promise.all(steps.map((s) => start(s.id, [])));
}

export function discoverScriptTests(root) {
	const dir = path.join(root, "scripts", "__tests__");
	if (!fs.existsSync(dir)) return [];
	return fs
		.readdirSync(dir)
		.filter((f) => f.endsWith(".test.mjs"))
		.sort()
		.map((f) => path.join(dir, f));
}

const stampPath = (root, name) => path.join(root, ".cache", "check", name);
const readStamp = (root, name) => {
	try {
		return fs.readFileSync(stampPath(root, name), "utf8").trim();
	} catch {
		return null;
	}
};
const writeStamp = (root, name, value) => {
	fs.mkdirSync(path.dirname(stampPath(root, name)), { recursive: true });
	fs.writeFileSync(stampPath(root, name), value);
};

const lockHash = (root) => {
	try {
		return crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "wally.lock"))).digest("hex");
	} catch {
		return null;
	}
};

// Re-run when the packages are gone, or when wally.lock changed since the last successful install (or never ran here).
export function needsInstall(root) {
	if (!fs.existsSync(path.join(root, "ServerPackages", "_Index"))) return true;
	const wallyTomlPath = path.join(root, "wally.toml");
	if (fs.existsSync(wallyTomlPath)) {
		const toml = fs.readFileSync(wallyTomlPath, "utf8");
		if (/^\s*\[dependencies\]\s*$/m.test(toml) && !fs.existsSync(path.join(root, "Packages", "_Index"))) {
			return true;
		}
	}
	const hash = lockHash(root);
	return hash === null || readStamp(root, "wally.stamp") !== hash;
}

export function markInstalled(root) {
	const hash = lockHash(root);
	if (hash !== null) writeStamp(root, "wally.stamp", hash);
}

export function luauLspVersion(rokitTomlText) {
	const line = rokitTomlText.split(/\r?\n/).find((l) => /^\s*luau-lsp\s*=/.test(l));
	if (!line) throw new Error("luau-lsp not found in rokit.toml");
	const value = line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["'].*$/g, "");
	return value.slice(value.lastIndexOf("@") + 1);
}

const rokitVersion = (root) => luauLspVersion(fs.readFileSync(path.join(root, "rokit.toml"), "utf8"));

export function needsTypes(root) {
	if (!fs.existsSync(path.join(root, "globalTypes.d.luau"))) return true;
	return readStamp(root, "types.stamp") !== rokitVersion(root);
}

export async function downloadTypes(root, fetchImpl = globalThis.fetch) {
	const version = rokitVersion(root);
	const url = `https://raw.githubusercontent.com/JohnnyMorganz/luau-lsp/${version}/scripts/globalTypes.d.luau`;
	const res = await fetchImpl(url);
	if (!res.ok) throw new Error(`download ${url} failed: HTTP ${res.status}`);
	fs.writeFileSync(path.join(root, "globalTypes.d.luau"), await res.text());
	writeStamp(root, "types.stamp", version);
}

export function missingToolMessage(command) {
	return `missing tool "${command}": run "rokit install" in the repo root, then open a new terminal so the Rokit shims are on PATH.`;
}

const NOISE_LINE = /^(?:\[INFO\]|\[WARN\] client does not allow didChangeWatchedFiles|Created sourcemap at )/;

export function trimFailureOutput(out, maxLines = 20) {
	const lines = String(out ?? "")
		.replace(/\r\n/g, "\n")
		.split("\n")
		.map((l) => l.trimEnd())
		.filter((l) => l.trim() !== "" && !NOISE_LINE.test(l));
	if (lines.length <= maxLines) return lines.join("\n");
	const rest = lines.length - maxLines;
	return [...lines.slice(0, maxLines), `... (+${rest} more lines)`].join("\n");
}

export function formatCheckReport({ profile, steps, results, mode = "default", maxLines = 20 }) {
	const byId = results instanceof Map ? results : new Map(results.map((r) => [r.id, r]));
	let pass = 0;
	let skip = 0;
	let fail = 0;
	for (const s of steps) {
		const r = byId.get(s.id);
		if (r.status === "PASS") pass++;
		else if (r.status === "SKIP") skip++;
		else fail++;
	}
	const ok = fail === 0;

	if (mode === "json") {
		return `${JSON.stringify(
			{
				ok,
				profile,
				summary: { pass, skip, fail },
				steps: steps.map((s) => {
					const r = byId.get(s.id);
					return {
						id: s.id,
						label: s.label,
						status: r.status,
						...(r.status === "FAIL" ? { out: trimFailureOutput(r.out, maxLines) } : {}),
					};
				}),
			},
			null,
			2,
		)}\n`;
	}

	if (mode === "compact") {
		if (ok) {
			return `PASS ${profile} (${pass}/${steps.length} passed${skip ? `, ${skip} skipped` : ""})\n`;
		}
		const out = [`FAIL ${profile} (${pass} passed, ${skip} skipped, ${fail} failed)`];
		for (const s of steps) {
			const r = byId.get(s.id);
			if (r.status !== "FAIL") continue;
			out.push(`FAIL ${s.id} (${s.label})`);
			const trimmed = trimFailureOutput(r.out, maxLines);
			if (trimmed) out.push(trimmed);
		}
		return `${out.join("\n")}\n`;
	}

	const out = [];
	for (const s of steps) {
		const r = byId.get(s.id);
		out.push(`${r.status} ${s.id} (${s.label})\n`);
		if (r.status !== "PASS" && r.status !== "SKIP" && r.out) {
			out.push(r.out.endsWith("\n") ? r.out : `${r.out}\n`);
		}
	}
	out.push(`SUMMARY ${pass} passed, ${skip} skipped, ${fail} failed\n`);
	return out.join("");
}
