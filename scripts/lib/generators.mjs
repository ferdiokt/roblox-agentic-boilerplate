// File generators behind scripts/new.mjs. Every function takes (root, ...), refuses to overwrite,
// validates before writing, and returns { created, manual } (root-relative, forward-slash paths).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractDefinedRemotes } from "./invariants.mjs";

const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "templates");
export const REMOTES_SENTINEL = "-- GENERATED REMOTES (new.mjs inserts here)";
const REMOTES_FILE = "src/shared/Remotes.luau";
const FEATURE_TEMPLATE = ".agents/skills/verify-game/feature-template.md";
const REMOTE_KINDS = { event: "RemoteEvent", unreliable: "UnreliableRemoteEvent", func: "RemoteFunction" };

const NAME = /^[A-Z][A-Za-z0-9]*$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function checkName(name) {
	if (typeof name !== "string" || !NAME.test(name)) {
		throw new Error(`invalid name "${name}": use PascalCase letters and digits (${NAME})`);
	}
}

// The generator appends the suffix itself, so "CollectService" would make CollectServiceService.luau.
function checkNoSuffix(name, suffix) {
	if (name.endsWith(suffix)) {
		throw new Error(`invalid name "${name}": leave out the "${suffix}" suffix; the generator adds it`);
	}
}

function checkSlug(slug, what) {
	if (typeof slug !== "string" || !SLUG.test(slug)) {
		throw new Error(`invalid ${what} "${slug}": use lowercase words joined by hyphens, like "buy-item"`);
	}
}

const titleOf = (slug) => slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const slugOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function template(file, vars) {
	const text = fs.readFileSync(path.join(TEMPLATES, file), "utf8");
	return text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k]);
}

function writeNew(root, rel, text) {
	const abs = path.join(root, rel);
	if (fs.existsSync(abs)) throw new Error(`${rel} already exists; refusing to overwrite`);
	fs.mkdirSync(path.dirname(abs), { recursive: true });
	fs.writeFileSync(abs, text, { flag: "wx" });
}

function fromTemplate(root, rel, file, vars, manual = []) {
	const abs = path.join(root, rel);
	if (fs.existsSync(abs)) throw new Error(`${rel} already exists; refusing to overwrite`);
	writeNew(root, rel, template(file, vars));
	return { created: [rel], manual };
}

export function createService(root, name) {
	checkName(name);
	checkNoSuffix(name, "Service");
	return fromTemplate(root, `src/server/Services/${name}Service.luau`, "service.luau.tmpl", { Name: name }, [
		"Validate every remote argument on the server; the bootstrap picks the service up automatically.",
	]);
}

export function createController(root, name) {
	checkName(name);
	checkNoSuffix(name, "Controller");
	return fromTemplate(root, `src/client/Controllers/${name}Controller.luau`, "controller.luau.tmpl", { Name: name }, [
		"The bootstrap picks the controller up automatically.",
	]);
}

function validateRemoteTarget(root, name, kind) {
	checkName(name);
	const cls = Object.hasOwn(REMOTE_KINDS, kind) ? REMOTE_KINDS[kind] : null;
	if (!cls) throw new Error(`invalid kind "${kind}": use ${Object.keys(REMOTE_KINDS).join(", ")}`);
	const abs = path.join(root, REMOTES_FILE);
	if (!fs.existsSync(abs)) throw new Error(`${REMOTES_FILE} does not exist`);
	const text = fs.readFileSync(abs, "utf8");
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	const at = lines.findIndex((l) => l.trim() === REMOTES_SENTINEL);
	if (at < 0) throw new Error(`${REMOTES_FILE} has no sentinel line "${REMOTES_SENTINEL}"`);
	if (lines.some((l) => new RegExp(`^\\s*${name}\\s*=`).test(l))) {
		throw new Error(`remote "${name}" is already defined in ${REMOTES_FILE}`);
	}
	return { abs, cls, eol, lines, at };
}

export function createRemote(root, name, kind) {
	const { abs, cls, eol, lines, at } = validateRemoteTarget(root, name, kind);
	const indent = /^\s*/.exec(lines[at])[0];
	lines.splice(at + 1, 0, `${indent}${name} = "${cls}",`);
	let next = lines.join(eol);
	const defined = [...extractDefinedRemotes(next)].sort();
	if (defined.length > 0 && /^export type RemoteName\s*=/m.test(next)) {
		const union = defined.map((n) => `"${n}"`).join(" | ");
		next = next.replace(/^export type RemoteName\s*=.*$/m, `export type RemoteName = ${union}`);
	}
	fs.writeFileSync(abs, next);
	return {
		created: [],
		manual: [`Added ${name} (${cls}) to ${REMOTES_FILE}; add the server handler and validate every argument.`],
	};
}

export function createSpec(root, modulePath) {
	const rel = String(modulePath).replace(/\\/g, "/").replace(/^\.\//, "");
	const parts = rel.split("/");
	if (parts[0] !== "src" || parts.length < 3 || parts.includes("..") || parts.includes(".")) {
		throw new Error(`"${modulePath}" must be a module path under src/ (src/<server|client|shared>/...)`);
	}
	if (!rel.endsWith(".luau")) throw new Error(`"${modulePath}" must be a .luau file`);
	if (!fs.existsSync(path.join(root, rel))) throw new Error(`${rel} does not exist`);
	const base = path.posix.basename(rel, ".luau");
	const specRel = path.posix.join("tests", ...parts.slice(2, -1), `${base}.spec.luau`);
	const requirePath = path.posix.relative(path.posix.dirname(specRel), rel.slice(0, -".luau".length));
	return fromTemplate(root, specRel, "spec.luau.tmpl", { Name: base, Require: requirePath }, [
		`Replace the placeholder test in ${specRel} with real behavior; run "lune run test".`,
	]);
}

function gameDir(root, game) {
	if (typeof game !== "string" || !SLUG.test(game)) throw new Error(`invalid game "${game}"`);
	const dir = path.join(root, "design", game);
	if (!fs.existsSync(dir)) throw new Error(`game folder design/${game}/ does not exist`);
	return dir;
}

function validateFeatureTarget(root, game, slug) {
	gameDir(root, game);
	checkSlug(slug, "feature slug");
	const rel = `design/${game}/features/${slug}.md`;
	if (fs.existsSync(path.join(root, rel))) throw new Error(`${rel} already exists; refusing to overwrite`);
	const tplPath = path.join(root, FEATURE_TEMPLATE);
	if (!fs.existsSync(tplPath)) throw new Error(`${FEATURE_TEMPLATE} does not exist`);
	return { rel, tplPath };
}

export function createFeature(root, game, slug) {
	const { rel, tplPath } = validateFeatureTarget(root, game, slug);
	const tpl = fs.readFileSync(tplPath, "utf8");
	writeNew(root, rel, tpl.replace("# <Feature name>", `# ${titleOf(slug)}`));
	return { created: [rel], manual: ["Fill in the sub-features, how a player reaches it, and how to drive it."] };
}

function validateSliceTarget(root, game, slug) {
	gameDir(root, game);
	checkSlug(slug, "slice slug");
	const rel = `design/${game}/TECH-PLAN.md`;
	const abs = path.join(root, rel);
	if (!fs.existsSync(abs)) throw new Error(`${rel} does not exist`);
	const text = fs.readFileSync(abs, "utf8");
	let max = 0;
	for (const m of text.matchAll(/^### Slice (\d+):\s*(.+?)\s*$/gm)) {
		max = Math.max(max, Number(m[1]));
		if (slugOf(m[2]) === slug) throw new Error(`slice "${slug}" already exists in ${rel} (Slice ${m[1]})`);
	}
	return { rel, abs, text, max };
}

export function createSlice(root, game, slug, options = {}) {
	const { rel, abs, text, max } = validateSliceTarget(root, game, slug);
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const n = max + 1;
	const description = options.description ?? "<What the player can do when this slice is done.>";
	const filesLines = options.files?.length
		? options.files.map((f) => `- \`${f}\``)
		: ["- (list each file as a backticked path)"];
	const provesLines = options.proves?.length
		? options.proves.map((p) => `- \`${p}\``)
		: ["- (list each design/<game>/features file as a backticked path)"];
	const skillsLines = options.skills?.length
		? options.skills.map((s) => `- \`${s}\``)
		: ["- (optional: list 2-4 skill names as backticked slugs, or omit to auto-infer)"];
	const block = [
		`### Slice ${n}: ${titleOf(slug)}`,
		description,
		"",
		"Files:",
		...filesLines,
		"",
		"Proves:",
		...provesLines,
		"",
		"Skills:",
		...skillsLines,
		"",
	].join(eol);
	fs.writeFileSync(abs, text.replace(/\s*$/, "") + eol + eol + block);
	return { created: [], manual: [`Added Slice ${n} to ${rel}; fill in its description, Files and Proves.`] };
}

export function createVertical(root, name, game = null) {
	checkName(name);
	checkNoSuffix(name, "Service");
	checkNoSuffix(name, "Controller");
	const slug = name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
	validateRemoteTarget(root, name, "event");

	const targets = [
		[`src/shared/${name}Logic.luau`, "vertical-logic.luau.tmpl"],
		[`src/server/Services/${name}Service.luau`, "vertical-service.luau.tmpl"],
		[`src/client/Controllers/${name}Controller.luau`, "vertical-controller.luau.tmpl"],
		[`tests/${name}Logic.spec.luau`, "vertical-spec.luau.tmpl"],
	];
	for (const [rel] of targets) {
		if (fs.existsSync(path.join(root, rel))) throw new Error(`${rel} already exists; refusing to overwrite`);
	}
	if (game !== null) {
		validateFeatureTarget(root, game, slug);
		validateSliceTarget(root, game, slug);
	}

	const created = [];
	for (const [rel, tmpl] of targets) {
		fromTemplate(root, rel, tmpl, { Name: name });
		created.push(rel);
	}
	createRemote(root, name, "event");

	const manual = [
		`Wired ${name} remote, server handler, client controller, and Lune spec; fill in game logic and run "node scripts/check.mjs --quick".`,
	];
	if (game !== null) {
		const feat = createFeature(root, game, slug);
		created.push(...feat.created);
		const files = [...targets.map(([rel]) => rel), REMOTES_FILE];
		const sliceRes = createSlice(root, game, slug, {
			description: `End-to-end ${titleOf(slug)} action, server validation, and client entrypoint.`,
			files,
			proves: feat.created,
			skills: ["roblox-networking", "roblox-security", "roblox-data", "verify-game"],
		});
		manual.push(...sliceRes.manual);
	}

	return { created, manual };
}
