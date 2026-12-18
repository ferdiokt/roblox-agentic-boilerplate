// Pipeline ledger behind scripts/pipeline.mjs. design/<game>/state.json is the source of truth;
// STATUS.md is generated from it. Every mutator edits the passed state in place and never writes;
// a mutator that throws leaves the state untouched.
import fs from "node:fs";
import path from "node:path";

export const STATUSES = ["pending", "building", "review", "qa", "fix", "done", "blocked"];
export const ACTIVE = ["building", "review", "qa", "fix"];
const TRANSITIONS = {
	building: ["review", "fix"],
	fix: ["review", "qa"],
	review: ["qa", "fix"],
	qa: ["done", "fix"],
};
const KEYS = ["game", "stage", "nextCheckpoint", "slices", "waitingOnUser", "updatedAt"];

// Lowercase, `/` separators, `.`/`..` segments and repeated slashes resolved, no trailing `/`.
export function normalizePath(p) {
	const posix = String(p).toLowerCase().replaceAll("\\", "/");
	return path.posix.normalize(posix).replace(/(.)\/+$/, "$1");
}

// Same path, or one is a folder holding the other.
const overlaps = (a, b) => a === b || b.startsWith(`${a}/`) || a.startsWith(`${b}/`);

export function orchestrationDir(root, game) {
	return path.join(root, ".orchestration", game);
}

export function statePath(root, game) {
	return path.join(orchestrationDir(root, game), "state.json");
}

export function loadState(root, game) {
	const file = statePath(root, game);
	if (!fs.existsSync(file)) throw new Error(`missing state.json for ${game}`);
	let s;
	try {
		s = JSON.parse(fs.readFileSync(file, "utf8"));
	} catch {
		throw new Error(`invalid state.json for ${game}`);
	}
	if (!s || typeof s !== "object" || !KEYS.every((k) => Object.hasOwn(s, k)) || !Array.isArray(s.slices)) {
		throw new Error(`invalid state.json for ${game}`);
	}
	return s;
}

export function saveState(root, game, state, now) {
	state.updatedAt = now ?? new Date().toISOString();
	const file = statePath(root, game);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
}

export function createState(game, stage, nextCheckpoint = "H1") {
	return { game, stage, nextCheckpoint, slices: [], waitingOnUser: "", updatedAt: null };
}

function find(state, id) {
	const s = state.slices.find((x) => x.id === id);
	if (!s) throw new Error(`unknown slice "${id}"`);
	return s;
}

export function addSlice(state, { id, name, files }) {
	if (state.slices.some((s) => s.id === id)) throw new Error(`duplicate slice "${id}"`);
	if (!Array.isArray(files) || files.length === 0) throw new Error(`slice "${id}" has no files`);
	state.slices.push({ id, name, status: "pending", ownerAgent: null, previousStatus: null, files: [...files], reason: null });
}

export function overlappingActive(state, files, excludeId) {
	const want = files.map(normalizePath);
	return state.slices
		.filter(
			(s) =>
				s.id !== excludeId &&
				ACTIVE.includes(s.status) &&
				s.files.some((f) => {
					const have = normalizePath(f);
					return want.some((w) => overlaps(w, have));
				}),
		)
		.map((s) => s.id);
}

export function startSlice(state, id, agent) {
	const s = find(state, id);
	if (s.status !== "pending") throw new Error(`slice "${id}" is ${s.status}`);
	const clash = overlappingActive(state, s.files);
	if (clash.length) throw new Error(`files overlap active slice(s): ${clash.join(", ")}`);
	s.status = "building";
	s.ownerAgent = agent;
}

export function moveSlice(state, id, status, agent) {
	const s = find(state, id);
	if (!(TRANSITIONS[s.status] ?? []).includes(status)) throw new Error(`illegal transition ${s.status} -> ${status}`);
	s.status = status;
	if (agent) s.ownerAgent = agent;
}

export function blockSlice(state, id, reason) {
	const s = find(state, id);
	if (s.status === "blocked" || s.status === "done") throw new Error(`slice "${id}" is ${s.status}`);
	s.previousStatus = s.status;
	s.reason = reason;
	s.status = "blocked";
}

export function unblockSlice(state, id) {
	const s = find(state, id);
	if (s.status !== "blocked") throw new Error(`slice "${id}" is ${s.status}`);
	const restored = s.previousStatus ?? "pending";
	if (ACTIVE.includes(restored)) {
		const clash = overlappingActive(state, s.files, id);
		if (clash.length) throw new Error(`files overlap active slice(s): ${clash.join(", ")}`);
	}
	s.status = restored;
	s.previousStatus = null;
	s.reason = null;
}

export function setFields(state, { stage, nextCheckpoint, waitingOnUser }) {
	if (stage != null) state.stage = stage;
	if (nextCheckpoint != null) state.nextCheckpoint = nextCheckpoint;
	if (waitingOnUser != null) state.waitingOnUser = waitingOnUser;
}

export function nextAction(state) {
	const sl = state.slices;
	const review = sl.find((s) => s.status === "review");
	if (review) return `${review.id}: needs QA (review -> qa)`;
	const qa = sl.find((s) => s.status === "qa");
	if (qa) return `${qa.id}: needs the reviewer verdict (qa -> done)`;
	const pending = sl.find((s) => s.status === "pending");
	if (pending) return `start ${pending.id} ${pending.name}`;
	const blocked = sl.find((s) => s.status === "blocked");
	if (blocked) return `${blocked.id}: blocked, ${blocked.reason}`;
	return state.waitingOnUser || "nothing pending";
}

export function checkScope(state, id, changedFiles, { strict = false } = {}) {
	const s = find(state, id);
	const allowed = s.files.map(normalizePath);
	const designPrefix = normalizePath(`design/${state.game}`);
	const orchPrefix = normalizePath(`.orchestration/${state.game}`);
	const matches = (fileNorm, ruleNorm) => fileNorm === ruleNorm || fileNorm.startsWith(`${ruleNorm}/`);

	const inScope = [];
	const outOfScope = [];
	const seen = new Set();
	for (const raw of changedFiles) {
		const clean = String(raw).trim().replaceAll("\\", "/").replace(/^\.\//, "");
		if (!clean || seen.has(clean)) continue;
		seen.add(clean);
		const norm = normalizePath(clean);
		const ok =
			allowed.some((a) => matches(norm, a)) ||
			(!strict && (matches(norm, designPrefix) || matches(norm, orchPrefix)));
		if (ok) inScope.push(clean);
		else outOfScope.push(clean);
	}
	inScope.sort();
	outOfScope.sort();
	return { ok: outOfScope.length === 0, slice: id, inScope, outOfScope };
}

export function renderStatus(state) {
	const sl = state.slices;
	const list = (items) => (items.length ? items.join("; ") : "none");
	return [
		`# ${state.game} status`,
		`Stage: ${state.stage} | Next checkpoint: ${state.nextCheckpoint}`,
		`Active: ${list(sl.filter((s) => ACTIVE.includes(s.status)).map((s) => `${s.id} ${s.status} ${s.ownerAgent ?? "-"}`))}`,
		`Done: ${list(sl.filter((s) => s.status === "done").map((s) => s.id))}`,
		`Blocked: ${list(sl.filter((s) => s.status === "blocked").map((s) => `${s.id} ${s.reason}`))}`,
		`Waiting on the user: ${state.waitingOnUser || "nothing pending"}`,
		`Next: ${nextAction(state)}`,
	];
}
