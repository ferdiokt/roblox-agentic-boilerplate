#!/usr/bin/env node
// Read-only context footprint reporter across root docs, team prompts, and skills.
// Usage: node scripts/measure-context.mjs [--root <dir>] [--json]
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const rootIdx = argv.indexOf("--root");
const root = rootIdx >= 0 && argv[rootIdx + 1] ? path.resolve(argv[rootIdx + 1]) : path.resolve(import.meta.dirname, "..");
const jsonMode = argv.includes("--json");

const estTokens = (bytes) => Math.ceil(bytes / 4);

function statFile(rel) {
	const abs = path.join(root, rel);
	if (!fs.existsSync(abs)) return { path: rel, exists: false, loc: 0, bytes: 0, tokens: 0 };
	const raw = fs.readFileSync(abs);
	const text = raw.toString("utf8");
	const loc = text.length === 0 ? 0 : text.replace(/\r\n/g, "\n").split("\n").length;
	return { path: rel, exists: true, loc, bytes: raw.length, tokens: estTokens(raw.length) };
}

function walkFiles(dirRel) {
	const absDir = path.join(root, dirRel);
	if (!fs.existsSync(absDir)) return [];
	const out = [];
	const walk = (d) => {
		for (const e of fs.readdirSync(d, { withFileTypes: true })) {
			const p = path.join(d, e.name);
			if (e.isDirectory()) walk(p);
			else out.push(path.relative(root, p).replaceAll("\\", "/"));
		}
	};
	walk(absDir);
	return out.sort();
}

function parseDescription(text) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
	if (!m) return "";
	const lines = m[1].split(/\r?\n/);
	const i = lines.findIndex((l) => /^description:/.test(l));
	if (i < 0) return "";
	let v = lines[i].slice("description:".length);
	for (let j = i + 1; j < lines.length && /^\s/.test(lines[j]); j++) v += ` ${lines[j]}`;
	return v.replace(/\s+/g, " ").trim().replace(/^[>|][+-]?\s*/, "").replace(/^(["'])([\s\S]*)\1$/, "$2");
}

function parseAgentFrontmatter(rel) {
	const text = fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
	const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
	const meta = { path: rel, bytes: Buffer.byteLength(text, "utf8"), loc: text.split("\n").length, skills: [] };
	if (!m) return meta;
	for (const line of m[1].split("\n")) {
		const c = line.indexOf(":");
		if (c < 0) continue;
		const k = line.slice(0, c).trim();
		const raw = line.slice(c + 1).trim();
		meta[k] = /^([[{"]|true$|false$|-?\d)/.test(raw) ? JSON.parse(raw) : raw;
	}
	return meta;
}

const matchesPattern = (skill, pat) => {
	const re = new RegExp(`^${String(pat).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
	return re.test(skill);
};

const vendoredPath = path.join(root, ".agents/skills/.vendored.json");
const vendored = fs.existsSync(vendoredPath) ? JSON.parse(fs.readFileSync(vendoredPath, "utf8")) : {};

const skillsDir = path.join(root, ".agents/skills");
const skillNames = fs.existsSync(skillsDir)
	? fs
			.readdirSync(skillsDir, { withFileTypes: true })
			.filter((e) => e.isDirectory() && fs.existsSync(path.join(skillsDir, e.name, "SKILL.md")))
			.map((e) => e.name)
			.sort()
	: [];

const skills = {};
let totalDescriptionBytes = 0;
let totalDescriptionOnlyBytes = 0;
const packs = {};

for (const name of skillNames) {
	const pack = vendored[name] || "authored";
	const skRel = `.agents/skills/${name}/SKILL.md`;
	const skStat = statFile(skRel);
	const skText = fs.readFileSync(path.join(root, skRel), "utf8");
	const desc = parseDescription(skText);
	const descBytes = Buffer.byteLength(desc, "utf8");
	totalDescriptionOnlyBytes += descBytes;
	totalDescriptionBytes += descBytes + Buffer.byteLength(name, "utf8") + 20;

	const dirFiles = walkFiles(`.agents/skills/${name}`).map(statFile);
	const dirBytes = dirFiles.reduce((a, b) => a + b.bytes, 0);
	const dirLoc = dirFiles.reduce((a, b) => a + b.loc, 0);

	skills[name] = {
		name,
		pack,
		skillMdBytes: skStat.bytes,
		skillMdLoc: skStat.loc,
		descBytes,
		descChars: desc.length,
		fileCount: dirFiles.length,
		dirBytes,
		dirLoc,
		dirTokens: estTokens(dirBytes),
	};

	if (!packs[pack]) packs[pack] = { skills: 0, files: 0, loc: 0, bytes: 0, tokens: 0 };
	packs[pack].skills++;
	packs[pack].files += dirFiles.length;
	packs[pack].loc += dirLoc;
	packs[pack].bytes += dirBytes;
	packs[pack].tokens = estTokens(packs[pack].bytes);
}

const rootDocs = ["AGENTS.md", "AGENT-RULES.md", "studio-profile.md"].map(statFile);
const teamFiles = [
	statFile("team/PRODUCER-REF.md"),
	statFile("team/team.json"),
	...walkFiles("team/agents").filter((f) => f.endsWith(".md")).map(statFile),
];
const templates = walkFiles("scripts/templates").map(statFile);
const indexFiles = [".agents/skills/INDEX.md", ".agents/skills/.vendored.json", "skills.manifest.json", "skills.overrides.json"]
	.map(statFile)
	.filter((x) => x.exists);
const schemaFiles = walkFiles("schemas").map(statFile);
const docsFiles = walkFiles("docs").map(statFile);

const agentsMdBytes = statFile("AGENTS.md").bytes;
const agentRulesBytes = statFile("AGENT-RULES.md").bytes;
const studioProfileBytes = statFile("studio-profile.md").bytes;
const producerRefBytes = statFile("team/PRODUCER-REF.md").bytes;

const agentMetaList = walkFiles("team/agents")
	.filter((f) => f.endsWith(".md"))
	.map(parseAgentFrontmatter);

const roles = {};
const agentDescBytes = agentMetaList.reduce((a, b) => a + Buffer.byteLength(b.description || "", "utf8") + 40, 0);
roles.producer = {
	role: "producer",
	promptBytes: agentsMdBytes,
	promptTokens: estTokens(agentsMdBytes),
	startupBytes: agentsMdBytes,
	startupTokens: estTokens(agentsMdBytes),
	scopedDescBytes: totalDescriptionBytes,
	allDescBytes: totalDescriptionBytes + agentDescBytes,
	startupAllHarnessesTokens: estTokens(agentsMdBytes + totalDescriptionBytes + agentDescBytes),
	assignedSkills: skillNames.length,
	assignedSkillMdBytes: Object.values(skills).reduce((a, b) => a + b.skillMdBytes, 0),
	assignedSkillDirBytes: Object.values(skills).reduce((a, b) => a + b.dirBytes, 0),
	onDemandRefTokens: estTokens(producerRefBytes),
};

for (const a of agentMetaList) {
	const matched = skillNames.filter((s) => (a.skills || []).some((p) => matchesPattern(s, p)));
	const scopedDescBytes = matched.reduce((acc, s) => acc + skills[s].descBytes + Buffer.byteLength(s, "utf8") + 20, 0);
	const assignedSkillMdBytes = matched.reduce((acc, s) => acc + skills[s].skillMdBytes, 0);
	const assignedSkillDirBytes = matched.reduce((acc, s) => acc + skills[s].dirBytes, 0);
	const startupBytes = a.bytes + (a.name === "blind-playtester" ? 0 : agentRulesBytes + studioProfileBytes);
	const allDescBytes = a.name === "blind-playtester" ? 0 : totalDescriptionBytes;
	roles[a.name] = {
		role: a.name,
		promptBytes: a.bytes,
		promptLoc: a.loc,
		promptTokens: estTokens(a.bytes),
		startupBytes,
		startupTokens: estTokens(startupBytes),
		scopedDescBytes,
		startupOmpTokens: estTokens(startupBytes + scopedDescBytes),
		allDescBytes,
		startupAllHarnessesTokens: estTokens(startupBytes + allDescBytes),
		assignedSkills: matched.length,
		assignedSkillNames: matched,
		assignedSkillMdBytes,
		assignedSkillMdTokens: estTokens(assignedSkillMdBytes),
		assignedSkillDirBytes,
		assignedSkillDirTokens: estTokens(assignedSkillDirBytes),
	};
}

const typicalSkillSets = {
	"gameplay-engineer": ["roblox-networking", "roblox-security", "roblox-data", "verify-game"],
	"code-reviewer": ["roblox-security", "roblox-networking", "roblox-luau"],
	"technical-architect": ["roblox-architecture", "roblox-networking", "roblox-security", "roblox-data"],
	"ui-engineer": ["roblox-ui", "de-ai-ui", "roblox-ui-typography", "roblox-ui-layout", "roblox-ui-mobile"],
};

const typicalRuns = {};
for (const [role, candidates] of Object.entries(typicalSkillSets)) {
	const r = roles[role];
	if (!r) continue;
	const loaded = candidates.filter((s) => skills[s] && (r.assignedSkillNames || []).includes(s));
	const loadedBytes = loaded.reduce((acc, s) => acc + skills[s].skillMdBytes, 0);
	typicalRuns[role] = {
		loadedSkills: loaded,
		loadedSkillMdBytes: loadedBytes,
		loadedSkillMdTokens: estTokens(loadedBytes),
		totalTypicalTokensAllHarnesses: r.startupAllHarnessesTokens + estTokens(loadedBytes),
		totalTypicalTokensOmp: r.startupOmpTokens + estTokens(loadedBytes),
	};
}

const allGroups = [...rootDocs, ...teamFiles, ...templates, ...indexFiles, ...schemaFiles, ...docsFiles];
const allSkillFiles = skillNames.flatMap((n) => walkFiles(`.agents/skills/${n}`).map(statFile));
const combinedUnique = new Map();
for (const item of [...allGroups, ...allSkillFiles]) {
	if (item.exists) combinedUnique.set(item.path, item);
}
const grandFiles = combinedUnique.size;
const grandLoc = [...combinedUnique.values()].reduce((a, b) => a + b.loc, 0);
const grandBytes = [...combinedUnique.values()].reduce((a, b) => a + b.bytes, 0);

const report = {
	totals: {
		files: grandFiles,
		loc: grandLoc,
		bytes: grandBytes,
		tokens: estTokens(grandBytes),
		skillCount: skillNames.length,
		totalDescriptionOnlyBytes,
		totalDescriptionBytes,
		totalDescriptionTokens: estTokens(totalDescriptionBytes),
		indexBytes: statFile(".agents/skills/INDEX.md").bytes,
	},
	packs,
	rootDocs,
	teamFiles,
	templates,
	indexFiles,
	schemaFiles,
	docsFiles,
	roles,
	typicalRuns,
	skills,
};

if (jsonMode) {
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
	console.log(
		`Total agent-facing text: ${grandFiles} files, ${grandLoc} LOC, ${grandBytes} bytes (~${estTokens(grandBytes)} tok)`,
	);
	console.log(`Skills: ${skillNames.length} | Descriptions total: ${totalDescriptionBytes} B (~${estTokens(totalDescriptionBytes)} tok) | INDEX.md: ${report.totals.indexBytes} B`);
	for (const [pack, p] of Object.entries(packs)) {
		console.log(`  pack ${pack}: ${p.skills} skills, ${p.files} files, ${p.loc} LOC, ${p.bytes} B (~${p.tokens} tok)`);
	}
	console.log("\nRoles:");
	for (const r of Object.values(roles)) {
		console.log(
			`  ${r.role.padEnd(20)} prompt=${String(r.promptTokens).padStart(4)}t  startup=${String(r.startupTokens).padStart(4)}t  allHarnesses=${String(r.startupAllHarnessesTokens).padStart(5)}t  skills=${r.assignedSkills}`,
		);
	}
}
