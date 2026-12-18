#!/usr/bin/env node
// Vendors third-party agent skills into .agents/skills (flat: <name>/SKILL.md, the layout every supported tool discovers).
//   node scripts/sync-skills.mjs              install the pinned refs from skills.manifest.json
//   node scripts/sync-skills.mjs --update     move every ref to the latest commit, then install
//   node scripts/sync-skills.mjs --outdated   list sources with newer commits upstream (Markdown); installs nothing
// Only directories recorded in <target>/.vendored.json are ever deleted; skills authored here are left alone.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { renderIndex } from "./lib/skill-index.mjs";
import { applySkillOverrides } from "./lib/skill-slim.mjs";

const root = resolve(import.meta.dirname, "..");
const manifestPath = join(root, "skills.manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const update = process.argv.includes("--update");
const target = join(root, manifest.target);
const ownedPath = join(target, ".vendored.json");
const licenseDir = join(root, "third_party", "skills");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

if (process.argv.includes("--outdated")) {
	for (const src of manifest.sources) {
		const head = git(root, "ls-remote", src.repo, "HEAD").split(/\s+/)[0];
		if (head !== src.ref) console.log(`- **${src.id}**: pinned ${src.ref.slice(0, 7)}, latest ${head.slice(0, 7)} (${src.repo}/compare/${src.ref.slice(0, 7)}...${head.slice(0, 7)})`);
	}
	process.exit(0);
}

// Expands a pattern such as "skills/*/*" ("*" = any single path segment) to directories under base.
function expand(base, pattern) {
	let dirs = [base];
	for (const seg of pattern.split("/")) {
		dirs = dirs.flatMap(d =>
			seg === "*"
				? readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith(".")).map(e => join(d, e.name))
				: existsSync(join(d, seg)) ? [join(d, seg)] : [],
		);
	}
	return dirs;
}

const previouslyOwned = existsSync(ownedPath) ? JSON.parse(readFileSync(ownedPath, "utf8")) : {};
const owned = {};
const work = mkdtempSync(join(tmpdir(), "skills-sync-"));
mkdirSync(target, { recursive: true });
mkdirSync(licenseDir, { recursive: true });

try {
	for (const src of manifest.sources) {
		const dir = join(work, src.id);
		mkdirSync(dir);
		git(dir, "init", "-q");
		git(dir, "remote", "add", "origin", src.repo);
		const ref = update ? git(dir, "ls-remote", "origin", "HEAD").split(/\s+/)[0] : src.ref;
		git(dir, "fetch", "-q", "--depth", "1", "origin", ref);
		git(dir, "checkout", "-q", "FETCH_HEAD");
		src.ref = ref;

		const include = src.include ? new Set(src.include) : null;
		const exclude = new Set(src.exclude ?? []);
		const found = src.skillDirs.flatMap(p => expand(dir, p)).filter(d => existsSync(join(d, "SKILL.md")));
		const names = new Set(found.map(d => basename(d)));
		for (const want of include ?? []) if (!names.has(want)) throw new Error(`${src.id}: skill "${want}" not found at ${ref}`);

		for (const skillDir of found) {
			const name = basename(skillDir);
			if ((include && !include.has(name)) || exclude.has(name)) continue;
			if (owned[name]) throw new Error(`skill "${name}" comes from both ${owned[name]} and ${src.id}`);
			const dest = join(target, name);
			if (existsSync(dest) && !previouslyOwned[name]) throw new Error(`${dest} exists and is not vendored; rename one of them`);
			rmSync(dest, { recursive: true, force: true });
			cpSync(skillDir, dest, { recursive: true });
			owned[name] = src.id;
		}
		const license = ["LICENSE", "LICENSE.md", "LICENSE.txt"].map(f => join(dir, f)).find(existsSync);
		if (license) cpSync(license, join(licenseDir, `${src.id}.LICENSE`));
		console.log(`${src.id}@${ref.slice(0, 12)}: ${Object.values(owned).filter(id => id === src.id).length} skills`);
	}

	for (const name of Object.keys(previouslyOwned)) {
		if (!owned[name]) {
			rmSync(join(target, name), { recursive: true, force: true });
			console.log(`removed ${name} (no longer in the manifest)`);
		}
	}
	writeFileSync(ownedPath, `${JSON.stringify(Object.fromEntries(Object.entries(owned).sort()), null, "\t")}\n`);
	if (update) writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
	const slimmed = applySkillOverrides(root);
	writeFileSync(join(target, "INDEX.md"), renderIndex(target));
	const authored = readdirSync(target).filter(n => statSync(join(target, n)).isDirectory() && !owned[n]);
	console.log(`${Object.keys(owned).length} vendored skills (${slimmed.updated.length} slimmed); authored here: ${authored.join(", ") || "none"}`);
} finally {
	rmSync(work, { recursive: true, force: true });
}
