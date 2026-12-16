// Builds a per-slice context pack (markdown) from design/<game>/TECH-PLAN.md.
import fs from "node:fs";
import path from "node:path";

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

const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n").trimEnd();

export function buildContextPack({ root, game, slice }) {
	const planPath = path.join(root, "design", game, "TECH-PLAN.md");
	if (!fs.existsSync(planPath)) throw new Error(`missing TECH-PLAN for ${game}`);
	const { heading, body } = parseSliceSection(read(planPath), slice);
	const files = extractFiles(body);
	const proves = extractProves(body);
	const out = [`# Context pack: ${game}, ${heading.replace(/^###\s*/, "")}`, ""];

	out.push("## Rules", "", "Read `AGENTS.md` (project rules, checks, autonomy) and `design/" + game + "/STATUS.md`. Load the skills that match this slice.", "");
	out.push("## Slice contract", "", heading, "", body, "");

	out.push("## Files", "");
	for (const f of files) {
		const abs = path.join(root, f);
		if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
			out.push(`### \`${f}\` (missing)`, "");
			continue;
		}
		out.push(`### \`${f}\``, "", "```", read(abs), "```", "");
	}

	out.push("## Features", "");
	if (proves.length === 0) out.push("(none listed)", "");
	for (const f of proves) {
		const abs = path.join(root, f);
		out.push(`### \`${f}\``, "", fs.existsSync(abs) && fs.statSync(abs).isFile() ? read(abs) : "(not written yet)", "");
	}

	out.push("## Decisions (last 20 lines)", "");
	const dec = path.join(root, "design", game, "DECISIONS.md");
	const decLines = fs.existsSync(dec) ? read(dec).split("\n").filter((l) => l.trim() !== "") : [];
	out.push(decLines.length ? decLines.slice(-20).join("\n") : "(none)", "");
	return out.join("\n");
}
