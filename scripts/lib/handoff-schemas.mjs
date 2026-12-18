// Zero-dependency JSON Schema validator for orchestration handoffs, pipeline state, QA gates, and team config.
import fs from "node:fs";
import path from "node:path";

const SCHEMAS_DIR = "schemas";

export const SCHEMA_FILES = {
	"pipeline-state": "pipeline-state.schema.json",
	"qa-gate": "qa-gate.schema.json",
	"release-actions": "release-actions.schema.json",
	"slice-handoff": "slice-handoff.schema.json",
	team: "team.schema.json",
};

function matchesType(value, expected) {
	if (expected === "null") return value === null;
	if (expected === "array") return Array.isArray(value);
	if (expected === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
	if (expected === "integer") return Number.isInteger(value);
	if (expected === "number") return typeof value === "number" && Number.isFinite(value);
	return typeof value === expected;
}

export function validateAgainstSchema(value, schema, pointer = "$") {
	const errors = [];

	if (schema.type !== undefined) {
		const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
		if (!allowed.some((t) => matchesType(value, t))) {
			errors.push(`${pointer}: expected type ${allowed.join("|")}`);
			return errors;
		}
	}

	if (schema.enum !== undefined && !schema.enum.includes(value)) {
		errors.push(`${pointer}: must be one of ${JSON.stringify(schema.enum)}`);
	}

	if (typeof value === "string") {
		if (schema.minLength !== undefined && value.length < schema.minLength) {
			errors.push(`${pointer}: length must be >= ${schema.minLength}`);
		}
		if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
			errors.push(`${pointer}: does not match ${schema.pattern}`);
		}
	}

	if (typeof value === "number") {
		if (schema.minimum !== undefined && value < schema.minimum) {
			errors.push(`${pointer}: must be >= ${schema.minimum}`);
		}
	}

	if (Array.isArray(value)) {
		if (schema.minItems !== undefined && value.length < schema.minItems) {
			errors.push(`${pointer}: must have >= ${schema.minItems} item(s)`);
		}
		if (schema.items) {
			for (let i = 0; i < value.length; i++) {
				errors.push(...validateAgainstSchema(value[i], schema.items, `${pointer}[${i}]`));
			}
		}
	}

	if (value !== null && typeof value === "object" && !Array.isArray(value)) {
		const keys = Object.keys(value);
		if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
			errors.push(`${pointer}: must have >= ${schema.minProperties} property(ies)`);
		}
		if (Array.isArray(schema.required)) {
			for (const req of schema.required) {
				if (!Object.hasOwn(value, req)) {
					errors.push(`${pointer}: missing required property "${req}"`);
				}
			}
		}
		const props = schema.properties ?? {};
		if (schema.additionalProperties === false) {
			for (const k of keys) {
				if (!Object.hasOwn(props, k)) {
					errors.push(`${pointer}: unexpected property "${k}"`);
				}
			}
		}
		for (const [k, propSchema] of Object.entries(props)) {
			if (Object.hasOwn(value, k)) {
				errors.push(...validateAgainstSchema(value[k], propSchema, `${pointer}.${k}`));
			}
		}
	}

	return errors;
}

export function loadSchema(root, schemaKey) {
	const filename = SCHEMA_FILES[schemaKey];
	if (!filename) {
		throw new Error(`unknown schema "${schemaKey}"; choose from ${Object.keys(SCHEMA_FILES).join(", ")}`);
	}
	const full = path.join(root, SCHEMAS_DIR, filename);
	if (!fs.existsSync(full)) {
		throw new Error(`missing schema file ${SCHEMAS_DIR}/${filename}`);
	}
	return JSON.parse(fs.readFileSync(full, "utf8"));
}

export function validateJsonFile(root, filePath, schemaKey) {
	const abs = path.isAbsolute(filePath) ? filePath : path.join(root, filePath);
	const rel = path.relative(root, abs).replaceAll("\\", "/");
	if (!fs.existsSync(abs)) {
		return { ok: false, file: rel, schema: schemaKey, errors: [`missing file ${rel}`] };
	}
	let data;
	try {
		data = JSON.parse(fs.readFileSync(abs, "utf8"));
	} catch (e) {
		return { ok: false, file: rel, schema: schemaKey, errors: [`invalid JSON: ${e.message}`] };
	}
	const schema = loadSchema(root, schemaKey);
	const errors = validateAgainstSchema(data, schema);

	if (schemaKey === "release-actions" && Array.isArray(data?.actions)) {
		const seen = new Set();
		for (const a of data.actions) {
			if (Number.isInteger(a?.number)) {
				if (seen.has(a.number)) errors.push(`$.actions: duplicate action number ${a.number}`);
				seen.add(a.number);
			}
		}
	}

	if (schemaKey === "slice-handoff" && data && typeof data === "object" && !Array.isArray(data)) {
		if (Array.isArray(data.changedFiles)) {
			for (const f of data.changedFiles) {
				if (typeof f === "string" && /^\.?orchestration\/|^\.orchestration\//.test(f.replaceAll("\\", "/"))) {
					errors.push(`$.changedFiles: must not list runtime orchestration state "${f}"`);
				}
			}
		}
		const fnMatch = /handoffs\/(.+)-(gameplay-engineer|ui-engineer|world-builder|feel-designer|code-reviewer|qa-tester|technical-architect|game-designer|release-manager|liveops-analyst)\.json$/.exec(
			rel,
		);
		if (fnMatch) {
			if (typeof data.slice === "string" && data.slice !== fnMatch[1]) {
				errors.push(`$.slice: "${data.slice}" does not match filename slice "${fnMatch[1]}"`);
			}
			if (typeof data.role === "string" && data.role !== fnMatch[2]) {
				errors.push(`$.role: "${data.role}" does not match filename role "${fnMatch[2]}"`);
			}
		}
	}

	return { ok: errors.length === 0, file: rel, schema: schemaKey, errors };
}

function validateAgentFrontmatter(root, teamSeats) {
	const errors = [];
	const agentsDir = path.join(root, "team", "agents");
	if (!fs.existsSync(agentsDir)) return errors;
	const validAccess = new Set(["full", "read-only", "blind"]);
	for (const f of fs.readdirSync(agentsDir).filter((x) => x.endsWith(".md")).sort()) {
		const rel = `team/agents/${f}`;
		const text = fs.readFileSync(path.join(agentsDir, f), "utf8").replace(/\r\n/g, "\n");
		const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
		if (!m) {
			errors.push({ file: rel, schema: "agent-frontmatter", errors: ["missing YAML frontmatter"] });
			continue;
		}
		const meta = {};
		const fileErrors = [];
		for (const line of m[1].split("\n")) {
			if (!line.trim() || line.trimStart().startsWith("#")) continue;
			const colon = line.indexOf(":");
			if (colon < 0) continue;
			const k = line.slice(0, colon).trim();
			const raw = line.slice(colon + 1).trim();
			try {
				meta[k] = /^([[{"]|true$|false$|-?\d+(\.\d+)?$)/.test(raw) ? JSON.parse(raw) : raw;
			} catch (e) {
				fileErrors.push(`invalid JSON value for "${k}": ${e.message}`);
			}
		}
		if (!meta.name || typeof meta.name !== "string") fileErrors.push("missing string name");
		if (!meta.description || typeof meta.description !== "string") fileErrors.push("missing string description");
		if (!meta.seat || !Object.hasOwn(teamSeats, meta.seat)) fileErrors.push(`unknown seat "${meta.seat}"`);
		if (!validAccess.has(meta.access)) fileErrors.push(`invalid access "${meta.access}"`);
		if (typeof meta.studio !== "boolean") fileErrors.push("studio must be boolean");
		if (!Array.isArray(meta.skills)) fileErrors.push("skills must be an array");
		if (fileErrors.length) errors.push({ file: rel, schema: "agent-frontmatter", errors: fileErrors });
	}
	return errors;
}

export function validateRepoSchemasAndHandoffs(root) {
	const results = [];

	// 1. Validate every schema JSON parses cleanly
	for (const [key, filename] of Object.entries(SCHEMA_FILES)) {
		const rel = `${SCHEMAS_DIR}/${filename}`;
		try {
			loadSchema(root, key);
			results.push({ ok: true, file: rel, schema: "json-schema", errors: [] });
		} catch (e) {
			results.push({ ok: false, file: rel, schema: "json-schema", errors: [e.message] });
		}
	}

	// 2. Validate team/team.json + team/agents/*.md
	const teamRes = validateJsonFile(root, "team/team.json", "team");
	results.push(teamRes);
	if (teamRes.ok) {
		const team = JSON.parse(fs.readFileSync(path.join(root, "team", "team.json"), "utf8"));
		for (const agentErr of validateAgentFrontmatter(root, team.seats)) {
			results.push({ ok: false, ...agentErr });
		}
	}

	// 3. Validate any runtime orchestration JSON files present under .orchestration/
	const orchRoot = path.join(root, ".orchestration");
	if (fs.existsSync(orchRoot)) {
		const walk = (dir) => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const abs = path.join(dir, entry.name);
				if (entry.isDirectory()) walk(abs);
				else if (entry.name.endsWith(".json")) {
					const rel = path.relative(root, abs).replaceAll("\\", "/");
					if (entry.name === "state.json") results.push(validateJsonFile(root, rel, "pipeline-state"));
					else if (entry.name === "gate.json") results.push(validateJsonFile(root, rel, "qa-gate"));
					else if (entry.name === "release-actions.json") results.push(validateJsonFile(root, rel, "release-actions"));
					else if (rel.includes("/handoffs/")) results.push(validateJsonFile(root, rel, "slice-handoff"));
				}
			}
		};
		walk(orchRoot);
	}

	const failures = results.filter((r) => !r.ok);
	return { ok: failures.length === 0, checked: results.length, failures };
}
