// Pure planning and cache helpers for scripts/check.mjs. Spawns nothing.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const PROFILES = {
	quick: ["format", "lint", "lune", "script-tests", "skill-index"],
	full: ["format", "lint", "lune", "script-tests", "skill-index", "install", "types", "typecheck", "build"],
};

const cmd = (command, ...args) => ({ cmd: command, args });

export function buildSteps({ profile, root, testFiles }) {
	void root;
	const all = {
		format: { label: "stylua", kind: "spawn", commands: [cmd("stylua", "--check", "src", "tests")], needs: [] },
		lint: { label: "selene", kind: "spawn", commands: [cmd("selene", "src")], needs: [] },
		lune: { label: "lune tests", kind: "spawn", commands: [cmd("lune", "run", "test")], needs: [] },
		"script-tests": {
			label: "node script tests",
			kind: "spawn",
			commands: [cmd("node", "--test", ...testFiles)],
			needs: [],
		},
		"skill-index": {
			label: "skill index",
			kind: "spawn",
			commands: [cmd("node", "scripts/skill-index.mjs", "--check")],
			needs: [],
		},
		install: { label: "wally install", kind: "spawn", commands: [cmd("wally", "install")], needs: [], cache: "install" },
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

export function needsInstall(root) {
	if (fs.existsSync(path.join(root, "ServerPackages", "_Index"))) return false;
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
