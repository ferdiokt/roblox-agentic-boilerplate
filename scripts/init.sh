#!/usr/bin/env bash
# Initializes a project created from the Roblox omp boilerplate (macOS / Linux; same steps as init.ps1).
# Safe to run again.
#
#   ./scripts/init.sh
#   ./scripts/init.sh --project-id tower-heist --datastore-name TowerHeist_v1
#
# Steps: check prerequisites, set the project id (and DataStore name), rokit install, restore missing
# vendored skills, install the Rojo and robloxstudio-mcp Studio plugins, git init (never commits), run checks.
set -euo pipefail

usage() {
	cat <<'EOF'
Usage: scripts/init.sh [options]
  --project-id <id>        workspace ProjectId and Rojo project name (default: folder name)
  --datastore-name <name>  live DataStore name in src/server/ServerConfig.luau (default: unchanged)
  --skip-tools             skip rokit install
  --skip-plugins           skip Studio plugin installs
  --skip-checks            skip format, lint and build checks
  -h, --help               show this help
EOF
}

PROJECT_ID=""
DATASTORE_NAME=""
SKIP_TOOLS=0
SKIP_PLUGINS=0
SKIP_CHECKS=0
while [ $# -gt 0 ]; do
	case "$1" in
		--project-id) PROJECT_ID="${2:?--project-id needs a value}"; shift 2 ;;
		--datastore-name) DATASTORE_NAME="${2:?--datastore-name needs a value}"; shift 2 ;;
		--skip-tools) SKIP_TOOLS=1; shift ;;
		--skip-plugins) SKIP_PLUGINS=1; shift ;;
		--skip-checks) SKIP_CHECKS=1; shift ;;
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

for f in default.project.json rokit.toml skills.manifest.json .omp/config.yml; do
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
if has omp; then ok "omp found"; else warn "omp not found on PATH: install it before starting the agents"; fi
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
	ok "rojo, selene, stylua, wally, luau-lsp, lune installed"
fi

step "Skills"
missing="$(node -e '
	const fs = require("fs");
	const p = ".omp/skills/.vendored.json";
	if (!fs.existsSync(p)) { console.log("all"); process.exit(0); }
	const owned = Object.keys(JSON.parse(fs.readFileSync(p, "utf8")));
	const gone = owned.filter(n => !fs.existsSync(`.omp/skills/${n}/SKILL.md`));
	console.log(gone.length ? gone.length : `ok ${owned.length}`);
')"
case "$missing" in
	ok*) ok "${missing#ok } vendored skills present" ;;
	all) node scripts/sync-skills.mjs ;;
	*) warn "$missing vendored skills missing; reinstalling"; node scripts/sync-skills.mjs ;;
esac
[ -f .omp/skills/roblox-studio-mcp/SKILL.md ] ||
	warn ".omp/skills/roblox-studio-mcp is missing: copy it from the boilerplate (it is authored, not vendored)"

if [ "$SKIP_PLUGINS" -eq 0 ]; then
	step "Studio plugins"
	if rojo plugin install; then ok "Rojo plugin"; else warn "Rojo plugin install failed: install it from Studio's plugin marketplace"; fi
	if npx -y @chrrxs/robloxstudio-mcp@latest --install-plugin; then
		ok "robloxstudio-mcp plugin"
	else
		warn "robloxstudio-mcp plugin install failed: omp installs it on first start (--auto-install-plugin)"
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

if [ "$SKIP_CHECKS" -eq 0 ]; then
	step "Checks"
	stylua --check src
	ok "stylua --check src"
	selene src
	ok "selene src"
	tmp="$(mktemp -d)"
	trap 'rm -rf "$tmp"' EXIT
	rojo build -o "$tmp/$PROJECT_ID.rbxl"
	ok "rojo build"
fi

step "Done. Next:"
cat <<'EOF'
    1. Fully close and reopen Roblox Studio (loads both plugins), open your place.
    2. rojo serve        then click Connect in the Rojo plugin.
    3. Fill in the TODOs in studio-profile.md.
    4. Optional: export ROBLOX_OPEN_CLOUD_API_KEY (and ROBLOX_CREATOR_GROUP_ID or ROBLOX_CREATOR_USER_ID)
       before starting omp, for products, settings and uploads.
    5. omp             the robloxstudio MCP starts from .omp/mcp.json; wait for the plugin to show Connected.
    6. Models per agent: .omp/config.yml (modelRoles).
EOF
