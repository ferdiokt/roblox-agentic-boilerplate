// Static architecture invariant checks for src/**/*.luau and tests/**/*.spec.luau.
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

function extractBalancedBraces(text, openBraceIndex) {
	let depth = 0;
	let inQuote = null;
	for (let i = openBraceIndex; i < text.length; i++) {
		const ch = text[i];
		if (inQuote) {
			if (ch === "\\") i++;
			else if (ch === inQuote) inQuote = null;
			continue;
		}
		if (ch === '"' || ch === "'" || ch === "`") {
			inQuote = ch;
			continue;
		}
		if (ch === "{") depth++;
		else if (ch === "}") {
			depth--;
			if (depth === 0) return text.slice(openBraceIndex, i + 1);
		}
	}
	return text.slice(openBraceIndex);
}

function lineNumberAt(text, index) {
	let line = 1;
	for (let i = 0; i < index && i < text.length; i++) {
		if (text[i] === "\n") line++;
	}
	return line;
}

function listFiles(dir, baseDir, suffix = ".luau") {
	if (!fs.existsSync(dir)) return [];
	const out = [];
	const walk = (cur) => {
		for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
			const abs = path.join(cur, entry.name);
			if (entry.isDirectory()) walk(abs);
			else if (entry.name.endsWith(suffix)) {
				out.push(path.relative(baseDir, abs).replaceAll("\\", "/"));
			}
		}
	};
	walk(dir);
	return out.sort();
}

export function checkInvariants(root) {
	const srcDir = path.join(root, "src");
	const testsDir = path.join(root, "tests");
	const files = listFiles(srcDir, root, ".luau");
	const testFiles = listFiles(testsDir, root, ".spec.luau");
	const violations = [];

	const remotesPath = path.join(root, "src", "shared", "Remotes.luau");
	const remotesRaw = fs.existsSync(remotesPath) ? fs.readFileSync(remotesPath, "utf8").replace(/\r\n/g, "\n") : null;
	const definedRemotes = remotesRaw ? extractDefinedRemotes(remotesRaw) : null;

	const legacyGlobalRe = /(?<![.\w:])\b(wait|spawn|delay)\s*\(/;
	const tickRe = /(?<![.\w:])\btick\s*\(/;
	const unsafeGlobalsRe = /(?<![.\w:])\b(loadstring|getfenv|setfenv)\s*\(/;
	const rawDataStoreRe = /:(?:GetDataStore|GetOrderedDataStore|GetAsync|SetAsync|UpdateAsync|RemoveAsync|IncrementAsync)\s*\(/;
	const rawOnServerRe = /\.OnServer(?:Event\s*:\s*Connect|Invoke\b)/;
	const invokeClientRe = /:InvokeClient\s*\(/;
	const clientServerRefRe = /\b(?:ServerScriptService|ServerStorage|DataStoreService|MemoryStoreService|MessagingService|ProfileStore|DataService)\b|:(?:FireClient|FireAllClients)\s*\(/;
	const sharedServerRefRe = /\b(?:ServerScriptService|ServerStorage|DataStoreService|MemoryStoreService|MessagingService|ProfileStore|DataService)\b/;
	const remoteCallRe = /Remotes\.(?:get|event|unreliable|func)\(\s*"([^"]+)"\s*\)/g;
	const registerCallRe = /\b[A-Za-z_][A-Za-z0-9_]*:register\s*\(\s*"([^"]+)"\s*,\s*\{/g;

	for (const rel of testFiles) {
		const raw = fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
		const firstLine = raw.split("\n")[0];
		if (firstLine !== "--!strict") {
			violations.push({ file: rel, line: 1, rule: "strict-mode", message: "first line must be --!strict" });
		}
	}

	if (remotesRaw && definedRemotes) {
		const strippedRemotes = stripCommentsPreserveLines(remotesRaw);
		const typeMatch = /export\s+type\s+RemoteName\s*=\s*([^\n]+)/.exec(strippedRemotes);
		if (typeMatch) {
			const typeLine = lineNumberAt(strippedRemotes, typeMatch.index);
			const rhs = typeMatch[1].trim();
			if (definedRemotes.size > 0) {
				const literals = [...rhs.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
				const literalSet = new Set(literals);
				const nonLiteralLeftover = rhs.replace(/"[^"]+"/g, "").replace(/[|\s]/g, "");
				const sameSize = literalSet.size === definedRemotes.size;
				const allMatch = sameSize && [...definedRemotes].every((name) => literalSet.has(name));
				if (!allMatch || nonLiteralLeftover !== "") {
					violations.push({
						file: "src/shared/Remotes.luau",
						line: typeLine,
						rule: "remotes-union-sync",
						message: "export type RemoteName must exactly match the union of DEFINITIONS keys",
					});
				}
			} else if (rhs !== "string" && rhs !== "never") {
				violations.push({
					file: "src/shared/Remotes.luau",
					line: typeLine,
					rule: "remotes-union-sync",
					message: "export type RemoteName must be string or never when DEFINITIONS is empty",
				});
			}
		}
		const defsMatch = /\bDEFINITIONS\b[^=]*=\s*\{/.exec(remotesRaw);
		if (defsMatch) {
			const defsBody = extractBalancedBraces(remotesRaw, defsMatch.index + defsMatch[0].length - 1);
			if (!defsBody.includes("-- GENERATED REMOTES (new.mjs inserts here)")) {
				violations.push({
					file: "src/shared/Remotes.luau",
					line: lineNumberAt(remotesRaw, defsMatch.index),
					rule: "remotes-sentinel",
					message: 'DEFINITIONS block must preserve "-- GENERATED REMOTES (new.mjs inserts here)" sentinel',
				});
			}
		}
	}

	for (const rel of files) {
		const raw = fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
		const rawLines = raw.split("\n");
		const stripped = stripCommentsPreserveLines(raw);
		const strippedLines = stripped.split("\n");

		// 1. strict-mode
		if (rawLines[0] !== "--!strict") {
			violations.push({ file: rel, line: 1, rule: "strict-mode", message: "first line must be --!strict" });
		}

		// Naming rules for Services/ and Controllers/
		const svcMatch = /^src\/server\/Services\/([^/]+)$/.exec(rel);
		if (svcMatch && !/^[A-Z][A-Za-z0-9]*Service\.luau$/.test(svcMatch[1])) {
			violations.push({
				file: rel,
				line: 1,
				rule: "service-naming",
				message: "service module in src/server/Services/ must use PascalCase *Service.luau",
			});
		}
		const ctlMatch = /^src\/client\/Controllers\/([^/]+)$/.exec(rel);
		if (ctlMatch && !/^[A-Z][A-Za-z0-9]*Controller\.luau$/.test(ctlMatch[1])) {
			violations.push({
				file: rel,
				line: 1,
				rule: "controller-naming",
				message: "controller module in src/client/Controllers/ must use PascalCase *Controller.luau",
			});
		}

		const isDataService = rel === "src/server/Services/DataService.luau";
		const isServer = rel.startsWith("src/server/");
		const isClient = rel.startsWith("src/client/");
		const isShared = rel.startsWith("src/shared/");
		const usesRemoteHandler = /\bRemoteHandler\b/.test(stripped) && /:handle\s*\(/.test(stripped);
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

			if (tickRe.test(sLine)) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-tick",
					message: "use os.clock() / DateTime / workspace:GetServerTimeNow() instead of tick()",
				});
			}

			const unsafe = unsafeGlobalsRe.exec(sLine);
			if (unsafe) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-unsafe-globals",
					message: `forbidden global ${unsafe[1]}()`,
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
				!usesRemoteHandler &&
				!fileRemoteExempt &&
				!rLine.includes("-- remote-handler-exempt:")
			) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-raw-remote-handler",
					message: "server remote handler must use RemoteHandler:handle(...) or include -- remote-handler-exempt: <reason>",
				});
			}

			if (isServer && invokeClientRe.test(sLine)) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-invoke-client",
					message: "server must not call :InvokeClient(); use a RemoteEvent instead",
				});
			}

			if (isClient && clientServerRefRe.test(sLine)) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-client-server-require",
					message: "client code must not reference server-only services, DataStores, or FireClient",
				});
			}

			if (isShared && sharedServerRefRe.test(sLine)) {
				violations.push({
					file: rel,
					line: lineNo,
					rule: "no-server-in-shared",
					message: "shared code must not reference server-only services or DataStores",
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

		// remote-handler-validation: every register("Name", { ... }) in a RemoteHandler file must set validate and rateLimit.
		if (isServer && /\bRemoteHandler\b/.test(stripped) && !fileRemoteExempt) {
			for (const m of stripped.matchAll(registerCallRe)) {
				const braceIndex = m.index + m[0].length - 1;
				const body = extractBalancedBraces(stripped, braceIndex);
				const lineNo = lineNumberAt(stripped, m.index);
				const rLine = rawLines[lineNo - 1] ?? "";
				if (rLine.includes("-- remote-handler-exempt:")) continue;
				const hasValidate = /\bvalidate\s*=/.test(body);
				const hasRateLimit = /\brateLimit\s*=/.test(body);
				if (!hasValidate || !hasRateLimit) {
					const missing = [!hasValidate && "validate", !hasRateLimit && "rateLimit"].filter(Boolean).join(" and ");
					violations.push({
						file: rel,
						line: lineNo,
						rule: "remote-handler-validation",
						message: `RemoteHandler:register("${m[1]}") must configure ${missing}`,
					});
				}
			}
		}

		// pure-module-spec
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
