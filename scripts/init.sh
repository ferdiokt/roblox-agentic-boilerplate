#!/usr/bin/env bash
# Initializes a project created from the Roblox agent-team boilerplate (macOS / Linux; same steps as init.ps1).
# Safe to run again.
#
#   ./scripts/init.sh
#   ./scripts/init.sh --project-id tower-heist --datastore-name TowerHeist_v1 --harness claude,codex
#
# Steps: check prerequisites, set the project id (and DataStore name), rokit install, wally install, Luau type
# definitions, restore missing vendored skills, write the coding-agent files (scripts/harness.mjs), install the
# Rojo and robloxstudio-mcp Studio plugins, git init (never commits), run checks.
set -euo pipefail

usage() {
	cat <<'EOF'
Usage: scripts/init.sh [options]
  --project-id <id>        workspace ProjectId and Rojo project name (default: folder name)
  --datastore-name <name>  live DataStore name in src/server/ServerConfig.luau (default: unchanged)
  --harness <list>         coding agents to write files for, comma separated: omp, claude, codex, cursor,
                           antigravity, opencode, or all (default: the last choice; first run: all)
  --skip-tools             skip rokit install
  --skip-plugins           skip Studio plugin installs
  --skip-checks            skip format, lint, test, type and build checks
  --clean-template         remove boilerplate-only tests, docs, reference fixtures and skill-sync workflow
  -h, --help               show this help
EOF
}

PROJECT_ID=""
DATASTORE_NAME=""
SKIP_TOOLS=0
SKIP_PLUGINS=0
SKIP_CHECKS=0
CLEAN_TEMPLATE=0
HARNESS=""
while [ $# -gt 0 ]; do
	case "$1" in
		--project-id) PROJECT_ID="${2:?--project-id needs a value}"; shift 2 ;;
		--datastore-name) DATASTORE_NAME="${2:?--datastore-name needs a value}"; shift 2 ;;
		--skip-tools) SKIP_TOOLS=1; shift ;;
		--skip-plugins) SKIP_PLUGINS=1; shift ;;
		--skip-checks) SKIP_CHECKS=1; shift ;;
		--clean-template) CLEAN_TEMPLATE=1; shift ;;
		--harness) HARNESS="${2:?--harness needs a value}"; shift 2 ;;
		-h | --help) usage; exit 0 ;;
		*) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
	esac
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ -t 1 ]; then C=$'\e[36m'; G=$'\e[32m'; Y=$'\e[33m'; R=$'\e[31m'; N=$'\e[0m'; else C=""; G=""; Y=""; R=""; N=""; fi
step() { printf '\n%s==> %s%s\n' "$C" "$1" "$N"; }
ok() { printf '    %sok%s  %s\n' "$G" "$N" "$1"; }
warn() { printf '    %s!!%s  %s\n' "$Y" "$N" "$1"; }
fail() { printf '    %sxx%s  %s\n' "$R" "$N" "$1" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }

# Replaces the first capture group's value in a file (no BOM, line endings kept). Uses node: portable across GNU/BSD.
set_value() { # file regex(with 2 groups: prefix, value) new_value -> prints "changed" or "same"
	node -e '
		const fs = require("fs");
		const [file, pattern, value] = process.argv.slice(1);
		const text = fs.readFileSync(file, "utf8");
		const next = text.replace(new RegExp(pattern), (_, prefix) => prefix + JSON.stringify(value));
		if (next !== text) fs.writeFileSync(file, next);
		console.log(next !== text ? "changed" : "same");
	' "$@"
}

for f in default.project.json rokit.toml skills.manifest.json team/team.json; do
	[ -f "$f" ] || fail "$f not found: run this from a copy of the boilerplate (scripts/init.sh)"
done

step "Prerequisites"
has git || fail "git not found: https://git-scm.com/downloads"
ok "$(git --version)"
has node || fail "Node.js not found (needed for the MCP server and skill sync): https://nodejs.org"
node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" -ge 20 ] || fail "Node.js 20+ required, found $(node --version)"
ok "node $(node --version)"
if [ "$SKIP_TOOLS" -eq 0 ] && ! has rokit; then
	fail "Rokit not found: install it from https://github.com/rojo-rbx/rokit, open a new terminal, rerun"
fi
case "$(uname -s)" in
	Linux) warn "Roblox Studio has no native Linux build: plugins and playtests need Studio under Wine (see robloxstudio-mcp docs)" ;;
esac

step "Project identity"
if [ -z "$PROJECT_ID" ]; then
	PROJECT_ID="$(basename "$ROOT" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//; s/-+$//')"
fi
[[ "$PROJECT_ID" =~ ^[a-z0-9][a-z0-9-]*$ ]] || fail "ProjectId '$PROJECT_ID' must be lowercase letters, digits and dashes"
a="$(set_value default.project.json '("name"\s*:\s*)"[^"]*"' "$PROJECT_ID")"
b="$(set_value default.project.json '("ProjectId"\s*:\s*)"[^"]*"' "$PROJECT_ID")"
if [ "$a" = changed ] || [ "$b" = changed ]; then ok "ProjectId set to '$PROJECT_ID'"; else ok "ProjectId already '$PROJECT_ID'"; fi
if [ -n "$DATASTORE_NAME" ]; then
	[[ "$DATASTORE_NAME" =~ ^[A-Za-z0-9_.-]{1,50}$ ]] || fail "DataStoreName '$DATASTORE_NAME' is not a valid DataStore name"
	if [ "$(set_value src/server/ServerConfig.luau '(DataStoreName\s*=\s*)"[^"]*"' "$DATASTORE_NAME")" = changed ]; then
		ok "DataStoreName set to '$DATASTORE_NAME'"
	else
		ok "DataStoreName already '$DATASTORE_NAME'"
	fi
else
	current="$(sed -nE 's/.*DataStoreName[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' src/server/ServerConfig.luau | head -n1)"
	ok "DataStoreName is '$current' (pass --datastore-name to change)"
fi

if [ "$SKIP_TOOLS" -eq 0 ]; then
	step "Toolchain (rokit install; approve new tools when Rokit asks)"
	rokit install
	ok "rojo, selene, stylua, wally, wally-package-types, luau-lsp, lune installed"
fi

step "Packages and type definitions"
if has wally; then
	wally install
	ok "wally install"
	if has rojo && has wally-package-types; then
		rojo sourcemap default.project.json -o sourcemap.json
		[ -d Packages ] && wally-package-types --sourcemap sourcemap.json Packages/
		[ -d ServerPackages ] && wally-package-types --sourcemap sourcemap.json ServerPackages/
		ok "wally-package-types"
	elif [ "$SKIP_CHECKS" -eq 0 ]; then
		warn "wally-package-types or rojo missing: run rokit install to export Wally package types"
	fi
elif [ "$SKIP_CHECKS" -eq 1 ]; then
	warn "wally not found: run rokit install, then wally install (the build needs ServerPackages)"
else
	fail "wally not found: run rokit install (or pass --skip-checks); the build needs ServerPackages"
fi
# Matches the pinned luau-lsp; downloaded every run so a version bump in rokit.toml refreshes it.
lsp_version="$(sed -nE 's/.*luau-lsp@([0-9.]+).*/\1/p' rokit.toml)"
curl -fsSL -o globalTypes.d.luau "https://raw.githubusercontent.com/JohnnyMorganz/luau-lsp/$lsp_version/scripts/globalTypes.d.luau"
ok "Roblox type definitions (luau-lsp $lsp_version)"

step "Skills"
missing="$(node -e '
	const fs = require("fs");
	const p = ".agents/skills/.vendored.json";
	if (!fs.existsSync(p)) { console.log("all"); process.exit(0); }
	const owned = Object.keys(JSON.parse(fs.readFileSync(p, "utf8")));
	const gone = owned.filter(n => !fs.existsSync(`.agents/skills/${n}/SKILL.md`));
	console.log(gone.length ? gone.length : `ok ${owned.length}`);
')"
case "$missing" in
	ok*) ok "${missing#ok } vendored skills present" ;;
	all) node scripts/sync-skills.mjs ;;
	*) warn "$missing vendored skills missing; reinstalling"; node scripts/sync-skills.mjs ;;
esac
[ -f .agents/skills/roblox-studio-mcp/SKILL.md ] ||
	warn ".agents/skills/roblox-studio-mcp is missing: copy it from the boilerplate (it is authored, not vendored)"

step "Agent files (scripts/harness.mjs)"
# shellcheck disable=SC2046 # split the comma list into words
node scripts/harness.mjs $(printf '%s' "$HARNESS" | tr ',' ' ')

if [ "$SKIP_PLUGINS" -eq 0 ]; then
	step "Studio plugins"
	if rojo plugin install; then ok "Rojo plugin"; else warn "Rojo plugin install failed: install it from Studio's plugin marketplace"; fi
	mcp_package="$(node -p "require('./team/team.json').mcpServers.robloxstudio.args.find(a => a.startsWith('@chrrxs/'))")"
	if npx -y "$mcp_package" --install-plugin; then
		ok "robloxstudio-mcp plugin"
	else
		warn "robloxstudio-mcp plugin install failed: the MCP server installs it on first start (--auto-install-plugin)"
	fi
fi

step "Git"
if [ -d .git ]; then
	ok "repository already initialized"
else
	git init -q
	git symbolic-ref HEAD refs/heads/main
	ok "git init (branch main); nothing committed"
fi
git config user.email >/dev/null 2>&1 ||
	warn 'git identity not set: git config --global user.name "You"; git config --global user.email "you@example.com"'

if [ "$CLEAN_TEMPLATE" -eq 1 ]; then
	step "Clean template-only files"
	node scripts/clean-template.mjs
	ok "template-only files removed"
fi

if [ "$SKIP_CHECKS" -eq 0 ]; then
	step "Checks"
	node scripts/check.mjs
	ok "node scripts/check.mjs"
fi

step "Done. Next:"
cat <<'EOF'
    1. Fully close and reopen Roblox Studio (loads both plugins), open your place.
    2. rojo serve        then click Connect in the Rojo plugin.
    3. Fill in the TODOs in studio-profile.md.
    4. Optional: export ROBLOX_OPEN_CLOUD_API_KEY (and ROBLOX_CREATOR_GROUP_ID or ROBLOX_CREATOR_USER_ID)
       before starting your coding agent, for products, settings and uploads.
    5. Start your coding agent here (omp, claude, codex, cursor, agy, opencode); it starts the robloxstudio MCP.
       Codex reads the project config only once you trust the project (it asks; headless: codex exec --trust).
       Wait for the Studio plugin to show Connected.
    6. Models per agent: team/team.json (seats), then node scripts/harness.mjs.
EOF
