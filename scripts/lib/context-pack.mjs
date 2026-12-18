// Builds a per-slice context pack (markdown) from design/<game>/TECH-PLAN.md.
import fs from "node:fs";
import path from "node:path";
import { extractSections } from "./skill-index.mjs";
import { renderRepoMap } from "./repo-map.mjs";

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function parseSliceSection(planText, slice) {
	const lines = planText.split(/\r?\n/);
	const want = String(slice).trim().toLowerCase();
	const found = [];
	for (let i = 0; i < lines.length; i++) {
		const m = /^### Slice (\d+):\s*(.+?)\s*$/.exec(lines[i]);
		if (!m) continue;
		if (m[1] !== want && slug(m[2]) !== want) continue;
		let end = i + 1;
		while (end < lines.length && !/^#{1,3}\s/.test(lines[end])) end++;
		found.push({ heading: lines[i].trim(), body: lines.slice(i + 1, end).join("\n").trim() });
	}
	if (found.length === 0) throw new Error(`slice "${slice}" not found in TECH-PLAN`);
	if (found.length > 1) throw new Error(`duplicate slice "${slice}"`);
	return found[0];
}

function block(body, label) {
	const lines = body.split(/\r?\n/);
	const start = lines.findIndex((l) => new RegExp(`^\\s*(?:[-*]\\s+)?\\**${label}:\\**\\s*$`).test(l));
	if (start < 0) return [];
	const out = [];
	for (const l of lines.slice(start + 1)) {
		if (l.trim() === "") {
			if (out.length === 0) continue;
			break;
		}
		const m = /^\s*[-*]\s+`([^`]+)`/.exec(l);
		if (!m) break;
		out.push(m[1]);
	}
	return out;
}

export function extractFiles(body) {
	const files = block(body, "Files");
	if (files.length === 0) throw new Error("slice has no Files: list");
	return files;
}

export const extractProves = (body) => block(body, "Proves");

export const extractSkills = (body) => block(body, "Skills");

function matchesSkillPattern(skill, pattern) {
	const escaped = String(pattern)
		.replace(/[.+?^${}()|[\]\\]/g, "\\$&")
		.replace(/\*/g, ".*");
	return new RegExp(`^${escaped}$`).test(skill);
}

function loadAgentSkills(root, agentName) {
	const file = path.join(root, "team", "agents", `${agentName}.md`);
	if (!fs.existsSync(file)) {
		throw new Error(`unknown agent "${agentName}" (missing team/agents/${agentName}.md)`);
	}
	const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
	const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
	if (!match) throw new Error(`${file}: missing frontmatter`);
	for (const line of match[1].split("\n")) {
		if (!line.trim() || line.trimStart().startsWith("#")) continue;
		const colon = line.indexOf(":");
		if (colon < 0) continue;
		const key = line.slice(0, colon).trim();
		const raw = line.slice(colon + 1).trim();
		if (key === "skills") {
			const value = /^([[{"]|true$|false$|-?\d+(\.\d+)?$)/.test(raw) ? JSON.parse(raw) : raw;
			if (!Array.isArray(value)) throw new Error(`${file}: skills must be a JSON array`);
			return value;
		}
	}
	return [];
}

export function inferSliceSkills({ files = [], body = "", proves = [] }) {
	const out = [];
	const add = (...names) => {
		for (const name of names) {
			if (!out.includes(name)) out.push(name);
		}
	};

	if (files.some((f) => f.includes("Remotes.luau") || f.includes("RemoteHandler")) || /\b(remote|network|replicat)/i.test(body)) {
		add("roblox-networking", "roblox-security");
	}
	if (
		files.some((f) => /DataService|DataTemplate|StoreName|Migration/.test(f)) ||
		/\b(save|datastore|profile|migration)/i.test(body)
	) {
		add("roblox-data");
	}
	if (
		files.some((f) => f.includes("src/client/Controllers/") || f.includes("Kit/Ui")) ||
		/\b(hud|ui|menu|shop|button|screen)\b/i.test(body)
	) {
		add("roblox-ui");
	}
	if (files.some((f) => f.includes("Kit/Audio")) || /\b(sound|music|audio|sfx)\b/i.test(body)) {
		add("sound");
	}
	if (/\b(combat|weapon|damage|melee|projectile)\b/i.test(body)) add("roblox-networking", "roblox-physics");
	if (/\b(round|lobby|match|team)\b/i.test(body)) add("roblox-architecture", "roblox-networking");
	if (/\b(npc|bot|enemy|pathfind)\b/i.test(body)) add("roblox-npc-ai");
	if (/\b(camera|cutscene)\b/i.test(body)) add("roblox-camera");
	if (/\b(input|touch|keybind|gamepad)\b/i.test(body)) add("roblox-input");
	if (/\b(vfx|particle|animation|aura|juice)\b/i.test(body)) add("roblox-animation-vfx");
	if (/\b(analytics|funnel)\b/i.test(body)) add("roblox-analytics");
	if (/\b(monetiz|game\s*pass|developer\s*product|receipt)\b/i.test(body)) add("roblox-monetization");

	if (proves.length > 0 && out.length < 4) add("verify-game");
	if (files.some((f) => f.startsWith("src/")) && out.length < 2) add("roblox-luau");

	return out.slice(0, 4);
}

export function resolveSliceSkills({ root, files = [], body = "", proves = [], explicitSkills = [], agent = null }) {
	const allowed = agent ? loadAgentSkills(root, agent) : null;
	let names;
	if (explicitSkills.length > 0) {
		names = [...new Set(explicitSkills)];
	} else {
		names = inferSliceSkills({ files, body, proves });
		if (allowed) {
			names = names.filter((skill) => allowed.some((pattern) => matchesSkillPattern(skill, pattern)));
		}
		names = names.slice(0, 4);
	}

	const skillsDir = path.join(root, ".agents", "skills");
	const hasSkillsDir = fs.existsSync(skillsDir);
	return names.map((name) => {
		if (!hasSkillsDir) return { name };
		const skillFile = path.join(skillsDir, name, "SKILL.md");
		if (fs.existsSync(skillFile) && fs.statSync(skillFile).isFile()) {
			const bytes = fs.statSync(skillFile).size;
			const readMode = bytes < 15360 ? "read whole" : "read relevant sections";
			return {
				name,
				path: `.agents/skills/${name}/SKILL.md`,
				bytes,
				readMode,
				...(bytes >= 15360 ? { sections: extractSections(fs.readFileSync(skillFile, "utf8")) } : {}),
			};
		}
		return { name, missing: true };
	});
}

const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n").trimEnd();

export function buildContextPack({ root, game, slice, agent = null }) {
	const planPath = path.join(root, "design", game, "TECH-PLAN.md");
	if (!fs.existsSync(planPath)) throw new Error(`missing TECH-PLAN for ${game}`);
	const { heading, body } = parseSliceSection(read(planPath), slice);
	const files = extractFiles(body);
	const proves = extractProves(body);
	const explicitSkills = extractSkills(body);
	const skills = resolveSliceSkills({ root, files, body, proves, explicitSkills, agent });
	const out = [`# Context pack: ${game}, ${heading.replace(/^###\s*/, "")}`, ""];

	out.push(
		"## Rules",
		"",
		"Read `AGENT-RULES.md` (worker rules, checks, skill loading) and `studio-profile.md`. This pack replaces the full design docs; load only the skills listed below (skip `INDEX.md` unless blocked).",
		"",
	);
	out.push("## Skills", "");
	if (skills.length === 0) {
		out.push("(none matched; check INDEX.md only if needed)");
	} else {
		for (const s of skills) {
			if (s.missing) out.push(`- \`${s.name}\` (missing)`);
			else if (s.path) {
				out.push(`- \`${s.name}\` (\`${s.path}\`, ${(s.bytes / 1024).toFixed(1)} KB, ${s.readMode})`);
				if (s.sections?.length) {
					out.push(`  Sections: ${s.sections.map((sec) => `${sec.title} (L${sec.start}-L${sec.end})`).join(", ")}`);
				}
			} else out.push(`- \`${s.name}\``);
		}
	}
	out.push("");
	out.push("## Slice contract", "", heading, "", body, "");

	out.push("## Files", "");
	for (const f of files) {
		const abs = path.join(root, f);
		const present = fs.existsSync(abs) && fs.statSync(abs).isFile();
		out.push(`- \`${f}\`${present ? "" : " (missing)"}`);
	}
	out.push("");

	out.push("## Features", "");
	if (proves.length === 0) out.push("(no Proves: list)", "");
	for (const f of proves) {
		const abs = path.join(root, f);
		out.push(`### \`${f}\``, "", fs.existsSync(abs) && fs.statSync(abs).isFile() ? read(abs) : "(not written yet)", "");
	}

	if (fs.existsSync(path.join(root, "src"))) {
		const mapLines = renderRepoMap(root).split("\n");
		const firstHeading = mapLines.findIndex((l) => l.startsWith("## "));
		const bodyLines = (firstHeading >= 0 ? mapLines.slice(firstHeading) : mapLines).map((l) =>
			l.startsWith("## ") ? `#${l}` : l,
		);
		out.push("## Repo map", "", ...bodyLines);
		if (bodyLines.at(-1) !== "") out.push("");
	}

	out.push("## Decisions (last 20 lines)", "");
	const dec = path.join(root, ".orchestration", game, "DECISIONS.md");
	const decLines = fs.existsSync(dec) ? read(dec).split("\n") : [];
	out.push(decLines.length ? decLines.slice(-20).join("\n") : "(none)", "");
	return out.join("\n");
}
