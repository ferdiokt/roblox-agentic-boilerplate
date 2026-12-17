// Static architecture invariant checks for src/**/*.luau.
import fs from "node:fs";
import path from "node:path";

function matchLongBracket(s, pos) {
	if (s[pos] !== "[") return null;
	let j = pos + 1;
	while (s[j] === "=") j++;
	if (s[j] !== "[") return null;
	return { eqCount: j - pos - 1, openLen: j - pos + 1 };
}

export function stripCommentsPreserveLines(text) {
	const s = text.replace(/\r\n/g, "\n");
	let out = "";
	let i = 0;

	while (i < s.length) {
		const ch = s[i];

		// Line or block comment.
		if (ch === "-" && s[i + 1] === "-") {
			const lb = matchLongBracket(s, i + 2);
			if (lb) {
				const close = `]${"=".repeat(lb.eqCount)}]`;
				const end = s.indexOf(close, i + 2 + lb.openLen);
				const stop = end < 0 ? s.length : end + close.length;
				for (let k = i; k < stop; k++) out += s[k] === "\n" ? "\n" : " ";
				i = stop;
			} else {
				const nl = s.indexOf("\n", i + 2);
				const stop = nl < 0 ? s.length : nl;
				out += " ".repeat(stop - i);
				i = stop;
			}
			continue;
		}

		// Long string [=[...]=].
		if (ch === "[") {
			const lb = matchLongBracket(s, i);
			if (lb) {
				const close = `]${"=".repeat(lb.eqCount)}]`;
				const end = s.indexOf(close, i + lb.openLen);
				const stop = end < 0 ? s.length : end + close.length;
				out += s.slice(i, stop);
				i = stop;
				continue;
			}
		}

		// Quoted or interpolated strings ("...", '...', `...`).
		if (ch === '"' || ch === "'" || ch === "`") {
			const quote = ch;
			let j = i + 1;
			while (j < s.length) {
				if (s[j] === "\\") {
					j += 2;
					continue;
				}
				if (s[j] === quote) {
					j++;
					break;
				}
				if (quote !== "`" && s[j] === "\n") break;
				j++;
			}
			out += s.slice(i, j);
			i = j;
			continue;
		}

		out += ch;
		i++;
	}
	return out;
}

export function extractDefinedRemotesMap(remotesSource) {
	const stripped = stripCommentsPreserveLines(remotesSource);
	const m = /\bDEFINITIONS\b[^=]*=\s*\{/.exec(stripped);
	if (!m) return new Map();

	let depth = 1;
	let pos = m.index + m[0].length;
	const start = pos;
	while (pos < stripped.length && depth > 0) {
		if (stripped[pos] === "{") depth++;
		else if (stripped[pos] === "}") depth--;
		pos++;
	}
	const body = stripped.slice(start, Math.max(start, pos - 1));
	const map = new Map();
	for (const entry of body.matchAll(/(?:\[\s*"([^"]+)"\s*\]|([A-Za-z_][A-Za-z0-9_]*))\s*=\s*"(RemoteEvent|UnreliableRemoteEvent|RemoteFunction)"/g)) {
		const name = entry[1] ?? entry[2];
		map.set(name, entry[3]);
	}
	return map;
}

export function extractDefinedRemotes(remotesSource) {
	return new Set(extractDefinedRemotesMap(remotesSource).keys());
}

function listLuauFiles(dir, baseDir) {
	if (!fs.existsSync(dir)) return [];
	const out = [];
	const walk = (cur) => {
		for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
			const abs = path.join(cur, entry.name);
			if (entry.isDirectory()) walk(abs);
			else if (entry.name.endsWith(".luau")) {
				out.push(path.relative(baseDir, abs).replaceAll("\\", "/"));
			}
		}
	};
	walk(dir);
	return out.sort();
}

export function checkInvariants(root) {
	const srcDir = path.join(root, "src");
	const files = listLuauFiles(srcDir, root);
	const violations = [];

	const remotesPath = path.join(root, "src", "shared", "Remotes.luau");
	const definedRemotes = fs.existsSync(remotesPath) ? extractDefinedRemotes(fs.readFileSync(remotesPath, "utf8")) : null;

	const legacyGlobalRe = /(?<![.\w:])\b(wait|spawn|delay)\s*\(/;
	const rawDataStoreRe = /:(?:GetDataStore|GetOrderedDataStore)\s*\(/;
	const rawOnServerRe = /\.OnServer(?:Event\s*:\s*Connect|Invoke\b)/;
	const remoteCallRe = /Remotes\.(?:get|event|unreliable|func)\(\s*"([^"]+)"\s*\)/g;

	for (const rel of files) {
		const raw = fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
		const rawLines = raw.split("\n");
		const stripped = stripCommentsPreserveLines(raw);
		const strippedLines = stripped.split("\n");

		// 1. strict-mode
		if (rawLines[0] !== "--!strict") {
			violations.push({ file: rel, line: 1, rule: "strict-mode", message: "first line must be --!strict" });
		}

		// 2-5. line-level rules
		const isDataService = rel === "src/server/Services/DataService.luau";
		const isServer = rel.startsWith("src/server/");
		const hasRemoteHandler = /\bRemoteHandler\b/.test(stripped);
		const fileRemoteExempt = rawLines.slice(0, 5).some((l) => l.includes("-- remote-handler-exempt:"));

		for (let i = 0; i < strippedLines.length; i++) {
			const sLine = strippedLines[i];
			const rLine = rawLines[i] ?? "";
			const lineNo = i + 1;

			const legacy = legacyGlobalRe.exec(sLine);
			if (legacy) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-legacy-globals",
					message: `use task.${legacy[1]}() instead of legacy ${legacy[1]}()`,
				});
			}

			if (!isDataService && rawDataStoreRe.test(sLine) && !rLine.includes("-- datastore-exempt:")) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-raw-datastore",
					message: "direct DataStore access outside DataService.luau requires -- datastore-exempt: <reason>",
				});
			}

			if (
				isServer &&
				rawOnServerRe.test(sLine) &&
				!hasRemoteHandler &&
				!fileRemoteExempt &&
				!rLine.includes("-- remote-handler-exempt:")
			) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-raw-remote-handler",
					message: "server remote handler must use RemoteHandler or include -- remote-handler-exempt: <reason>",
				});
			}

			if (definedRemotes) {
				for (const call of sLine.matchAll(remoteCallRe)) {
					if (!definedRemotes.has(call[1])) {
						violations.push({
							file: rel,
							line: lineNo,
							rule: "known-remote-name",
							message: `remote "${call[1]}" is not defined in src/shared/Remotes.luau`,
						});
					}
				}
			}
		}

		// 6. pure-module-spec
		const kitMatch = /^src\/shared\/Kit\/([^/]+)\.luau$/.exec(rel);
		if (kitMatch) {
			const expectedSpec = `tests/Kit/${kitMatch[1]}.spec.luau`;
			if (!fs.existsSync(path.join(root, expectedSpec))) {
				violations.push({
					file: rel,
					line: 1,
					rule: "pure-module-spec",
					message: `missing spec ${expectedSpec}`,
				});
			}
		}
		const logicMatch = /^src\/shared\/([^/]+Logic)\.luau$/.exec(rel);
		if (logicMatch) {
			const expectedSpec = `tests/${logicMatch[1]}.spec.luau`;
			if (!fs.existsSync(path.join(root, expectedSpec))) {
				violations.push({
					file: rel,
					line: 1,
					rule: "pure-module-spec",
					message: `missing spec ${expectedSpec}`,
				});
			}
		}
	}

	return { ok: violations.length === 0, violations };
}
