// Applies deterministic trigger-description overrides from skills.overrides.json to .agents/skills/*/SKILL.md.
import fs from "node:fs";
import path from "node:path";

const OVERRIDES_FILE = "skills.overrides.json";

export function loadOverrides(root) {
	const full = path.join(root, OVERRIDES_FILE);
	if (!fs.existsSync(full)) return null;
	return JSON.parse(fs.readFileSync(full, "utf8"));
}

export function extractFrontmatterDescription(text) {
	const normalized = text.replace(/\r\n/g, "\n");
	const m = /^---\n([\s\S]*?)\n---/.exec(normalized);
	if (!m) return "";
	const lines = m[1].split("\n");
	const i = lines.findIndex((l) => /^description:/.test(l));
	if (i < 0) return "";
	let v = lines[i].slice("description:".length);
	for (let j = i + 1; j < lines.length && /^\s/.test(lines[j]); j++) v += ` ${lines[j]}`;
	v = v.replace(/\s+/g, " ").trim().replace(/^[>|][+-]?\s*/, "");
	if (/^".*"$/.test(v)) {
		try {
			return JSON.parse(v);
		} catch {
			return v.slice(1, -1);
		}
	}
	if (/^'.*'$/.test(v)) return v.slice(1, -1);
	return v;
}

export function rewriteFrontmatterDescription(text, newDesc) {
	const normalized = text.replace(/\r\n/g, "\n");
	const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
	if (!m) throw new Error("SKILL.md missing YAML frontmatter");
	const lines = m[1].split("\n");
	const i = lines.findIndex((l) => /^description:/.test(l));
	const replacement = `description: ${JSON.stringify(newDesc)}`;
	if (i < 0) {
		lines.push(replacement);
	} else {
		let end = i + 1;
		while (end < lines.length && /^\s/.test(lines[end])) end++;
		lines.splice(i, end - i, replacement);
	}
	return `---\n${lines.join("\n")}\n---\n${m[2]}`;
}

export function applySkillOverrides(root) {
	const cfg = loadOverrides(root);
	if (!cfg?.descriptions) return { updated: [] };
	const skillsDir = path.join(root, ".agents", "skills");
	if (!fs.existsSync(skillsDir)) return { updated: [] };

	const updated = [];
	for (const [name, desc] of Object.entries(cfg.descriptions)) {
		const skPath = path.join(skillsDir, name, "SKILL.md");
		if (!fs.existsSync(skPath)) continue;
		const before = fs.readFileSync(skPath, "utf8");
		const after = rewriteFrontmatterDescription(before, desc);
		if (before !== after) {
			fs.writeFileSync(skPath, after);
			updated.push(name);
		}
	}
	return { updated };
}

export function checkSkillOverrides(root) {
	const cfg = loadOverrides(root);
	if (!cfg) return { ok: false, errors: [`missing ${OVERRIDES_FILE}`], totalDescriptionBytes: 0 };

	const skillsDir = path.join(root, ".agents", "skills");
	if (!fs.existsSync(skillsDir)) return { ok: false, errors: ["missing .agents/skills"], totalDescriptionBytes: 0 };

	const dirs = fs
		.readdirSync(skillsDir, { withFileTypes: true })
		.filter((e) => e.isDirectory() && fs.existsSync(path.join(skillsDir, e.name, "SKILL.md")))
		.map((e) => e.name)
		.sort();

	const errors = [];
	let totalDescriptionBytes = 0;
	const maxChars = cfg.maxDescriptionChars ?? 160;
	const maxTotalBytes = cfg.maxTotalDescriptionBytes ?? 8500;

	for (const name of dirs) {
		const skPath = path.join(skillsDir, name, "SKILL.md");
		const text = fs.readFileSync(skPath, "utf8");
		const desc = extractFrontmatterDescription(text);
		totalDescriptionBytes += Buffer.byteLength(desc, "utf8") + Buffer.byteLength(name, "utf8") + 20;

		if (desc.length > maxChars) {
			errors.push(`${name}: description is ${desc.length} chars (max ${maxChars})`);
		}
		if (cfg.descriptions && Object.hasOwn(cfg.descriptions, name)) {
			if (desc !== cfg.descriptions[name]) {
				errors.push(`${name}: SKILL.md description differs from ${OVERRIDES_FILE}`);
			}
		} else if (cfg.descriptions) {
			errors.push(`${name}: missing entry in ${OVERRIDES_FILE}`);
		}
	}

	if (cfg.descriptions) {
		for (const key of Object.keys(cfg.descriptions)) {
			if (!dirs.includes(key)) {
				errors.push(`${OVERRIDES_FILE}: stale key "${key}" not present in .agents/skills/`);
			}
		}
	}

	if (totalDescriptionBytes > maxTotalBytes) {
		errors.push(`total skill descriptions ${totalDescriptionBytes} B exceeds budget ${maxTotalBytes} B`);
	}

	return { ok: errors.length === 0, errors, totalDescriptionBytes };
}
