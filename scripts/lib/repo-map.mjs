// Renders a compact repository map (REPO-MAP.md) from src/**/*.luau. Deterministic, zero timestamps.
import fs from "node:fs";
import path from "node:path";
import { extractDefinedRemotesMap, stripCommentsPreserveLines } from "./invariants.mjs";

function listDirectLuau(dir) {
	if (!fs.existsSync(dir)) return [];
	return fs
		.readdirSync(dir, { withFileTypes: true })
		.filter((e) => e.isFile() && e.name.endsWith(".luau"))
		.map((e) => e.name)
		.sort();
}

function listRecursiveLuau(dir, baseDir) {
	if (!fs.existsSync(dir)) return [];
	const out = [];
	const walk = (cur) => {
		for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
			const abs = path.join(cur, e.name);
			if (e.isDirectory()) walk(abs);
			else if (e.isFile() && e.name.endsWith(".luau")) {
				out.push(path.relative(baseDir, abs).replaceAll("\\", "/"));
			}
		}
	};
	walk(dir);
	return out.sort();
}

function extractInlineTableKeys(tableBody) {
	const keys = [];
	let depth = 0;
	let token = "";
	let expectKey = true;
	let inQuote = null;
	for (let i = 0; i < tableBody.length; i++) {
		const ch = tableBody[i];
		if (inQuote) {
			if (ch === "\\") i++;
			else if (ch === inQuote) inQuote = null;
			continue;
		}
		if (ch === '"' || ch === "'") {
			inQuote = ch;
			continue;
		}
		if (ch === "{" || ch === "(" || ch === "[") {
			depth++;
			token = "";
			expectKey = false;
			continue;
		}
		if (ch === "}" || ch === ")" || ch === "]") {
			depth = Math.max(0, depth - 1);
			continue;
		}
		if (depth !== 0) continue;
		if (ch === "," || ch === ";") {
			expectKey = true;
			token = "";
			continue;
		}
		if (!expectKey) continue;
		if (/[A-Za-z0-9_]/.test(ch)) {
			token += ch;
		} else if (/\s/.test(ch)) {
			if (token.length > 0) {
				let k = i;
				while (k < tableBody.length && /\s/.test(tableBody[k])) k++;
				if (tableBody[k] === "=") {
					if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(token) && !token.startsWith("_")) {
						keys.push(token);
					}
					expectKey = false;
				}
				token = "";
			}
		} else if (ch === "=") {
			if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(token) && !token.startsWith("_")) {
				keys.push(token);
			}
			token = "";
			expectKey = false;
		} else {
			token = "";
		}
	}
	return keys;
}

export function extractModuleExports(source, moduleName) {
	const stripped = stripCommentsPreserveLines(source).trimEnd();
	const exportsList = [];
	const add = (name) => {
		if (name && !name.startsWith("_") && !exportsList.includes(name)) exportsList.push(name);
	};

	const identReturn = /(?:^|\n)\s*return\s+(?:table\.freeze\s*\(\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*\)?\s*$/.exec(stripped);
	const target = identReturn ? identReturn[1] : moduleName;
	const escapedTarget = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

	for (const m of stripped.matchAll(new RegExp(`function\\s+${escapedTarget}[.:]([A-Za-z_][A-Za-z0-9_]*)\\s*\\(`, "g"))) {
		add(m[1]);
	}
	for (const m of stripped.matchAll(new RegExp(`(?:^|\\n)\\s*${escapedTarget}\\.([A-Za-z_][A-Za-z0-9_]*)\\s*=`, "g"))) {
		add(m[1]);
	}

	const tableReturn = /(?:^|\n)\s*return\s+(?:table\.freeze\s*\(\s*)?\{([\s\S]*)\}\s*\)?\s*$/.exec(stripped);
	if (tableReturn) {
		for (const key of extractInlineTableKeys(tableReturn[1])) {
			add(key);
		}
	}

	return exportsList;
}

function formatModuleLine(root, rel, displayName = rel) {
	const base = path.posix.basename(rel, ".luau");
	const exportsList = extractModuleExports(fs.readFileSync(path.join(root, rel), "utf8"), base);
	if (exportsList.length === 0) return `- \`${displayName}\``;
	return `- \`${displayName}\` (${exportsList.map((e) => `\`${e}\``).join(", ")})`;
}

export function renderRepoMap(root) {
	const servicesDir = path.join(root, "src", "server", "Services");
	const services = listDirectLuau(servicesDir).map((f) =>
		formatModuleLine(root, `src/server/Services/${f}`, f.slice(0, -".luau".length)),
	);

	const controllersDir = path.join(root, "src", "client", "Controllers");
	const controllers = listDirectLuau(controllersDir).map((f) =>
		formatModuleLine(root, `src/client/Controllers/${f}`, f.slice(0, -".luau".length)),
	);

	const remotesPath = path.join(root, "src", "shared", "Remotes.luau");
	const remotes = [];
	if (fs.existsSync(remotesPath)) {
		const map = extractDefinedRemotesMap(fs.readFileSync(remotesPath, "utf8"));
		for (const name of [...map.keys()].sort()) {
			remotes.push(`- \`${name}\` (${map.get(name)})`);
		}
	}

	const kitAndSharedSet = new Set();
	for (const rel of listRecursiveLuau(path.join(root, "src", "shared"), root)) {
		if (rel !== "src/shared/Remotes.luau") kitAndSharedSet.add(rel);
	}
	for (const scope of ["server", "client"]) {
		for (const rel of listRecursiveLuau(path.join(root, "src", scope, "Kit"), root)) {
			kitAndSharedSet.add(rel);
		}
	}
	const kitAndShared = [...kitAndSharedSet].sort().map((rel) => formatModuleLine(root, rel));

	const serverHelpers = listDirectLuau(path.join(root, "src", "server"))
		.filter((f) => f !== "init.server.luau")
		.map((f) => formatModuleLine(root, `src/server/${f}`, f.slice(0, -".luau".length)));

	const hooksSet = new Set();
	for (const rel of listRecursiveLuau(path.join(root, "src", "server"), root)) {
		const stripped = stripCommentsPreserveLines(fs.readFileSync(path.join(root, rel), "utf8"));
		for (const m of stripped.matchAll(/DevHooks\.register\(\s*"([^"]+)"/g)) {
			hooksSet.add(`- \`${m[1]}\` (hook)`);
		}
		for (const m of stripped.matchAll(/DevHooks\.provideState\(\s*"([^"]+)"/g)) {
			hooksSet.add(`- \`${m[1]}\` (state)`);
		}
	}
	const devHooks = [...hooksSet].sort();

	const section = (title, lines) => [`## ${title}`, "", ...(lines.length ? lines : ["- (none)"]), ""];

	return [
		"# Repo map",
		"",
		"Generated by `node scripts/repo-map.mjs`; do not edit.",
		"",
		...section("Services (src/server/Services/)", services),
		...section("Controllers (src/client/Controllers/)", controllers),
		...section("Remotes (src/shared/Remotes.luau)", remotes),
		...section("Kit & Shared", kitAndShared),
		...section("Server helpers (src/server/)", serverHelpers),
		...section("DevHooks", devHooks),
	].join("\n");
}
