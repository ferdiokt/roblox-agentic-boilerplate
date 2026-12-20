<#
.SYNOPSIS
  Initializes a project created from the Roblox agent-team boilerplate. Safe to run again.

.DESCRIPTION
  1. Checks prerequisites (git, Node.js 20+, Rokit).
  2. Sets the project id in default.project.json and, if given, the DataStore name.
  3. Installs the pinned toolchain (rokit install), Wally packages, Luau type definitions,
     and vendored skills if any are missing.
  4. Writes the agent files for your coding agents (scripts/harness.mjs).
  5. Installs the Rojo and robloxstudio-mcp Studio plugins.
  6. Runs git init if needed (never commits).
  7. Runs the format, lint, test, type and build checks.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\init.ps1
  powershell -ExecutionPolicy Bypass -File scripts\init.ps1 -ProjectId tower-heist -DataStoreName TowerHeist_v1 -Harness claude,codex
  powershell -ExecutionPolicy Bypass -File scripts\init.ps1 -ProjectId tower-heist -CleanTemplate
#>
[CmdletBinding()]
param(
	# Identifies this game's place (workspace attribute ProjectId and the Rojo project name). Default: folder name.
	[string]$ProjectId,
	# Live DataStore name in src/server/ServerConfig.luau. Default: leave as is.
	[string]$DataStoreName,
	# Coding agents to write files for: omp, claude, codex, cursor, antigravity, opencode, or all. Default: the last choice (first run: all).
	[string[]]$Harness,
	[switch]$SkipTools,
	[switch]$SkipPlugins,
	[switch]$SkipChecks,
	# Remove boilerplate-only tests, docs, reference fixtures and skill-sync workflow for a clean game repo.
	[switch]$CleanTemplate
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Utf8 = New-Object System.Text.UTF8Encoding($false) # no BOM: Rojo, Lune and selene choke on it

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Ok($msg) { Write-Host "    ok  $msg" -ForegroundColor Green }
function Warn($msg) { Write-Host "    !!  $msg" -ForegroundColor Yellow }
function Fail($msg) { Write-Host "    xx  $msg" -ForegroundColor Red; exit 1 }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Run($exe, [string[]]$argv) {
	& $exe @argv
	if ($LASTEXITCODE -ne 0) { Fail "$exe $($argv -join ' ') exited with $LASTEXITCODE" }
}
function Edit-File($path, $pattern, $replacement) {
	$full = Join-Path $Root $path
	$text = [IO.File]::ReadAllText($full)
	$new = [regex]::Replace($text, $pattern, $replacement)
	if ($new -ne $text) { [IO.File]::WriteAllText($full, $new, $Utf8); return $true }
	return $false
}

foreach ($f in 'default.project.json', 'rokit.toml', 'skills.manifest.json', 'team\team.json') {
	if (-not (Test-Path (Join-Path $Root $f))) { Fail "$f not found: run this from a copy of the boilerplate (scripts\init.ps1)" }
}

Step 'Prerequisites'
if (-not (Has git)) { Fail 'git not found: https://git-scm.com/download/win' }
Ok (git --version)
if (-not (Has node)) { Fail 'Node.js not found (needed for the MCP server and skill sync): https://nodejs.org' }
$nodeMajor = [int]((node --version).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 20) { Fail "Node.js 20+ required, found $(node --version)" }
Ok "node $(node --version)"
if (-not $SkipTools -and -not (Has rokit)) {
	Fail 'Rokit not found: install it from https://github.com/rojo-rbx/rokit, open a new terminal, rerun'
}

Step 'Project identity'
if (-not $ProjectId) {
	$ProjectId = ((Split-Path -Leaf $Root).ToLower() -replace '[^a-z0-9]+', '-').Trim('-')
}
if ($ProjectId -notmatch '^[a-z0-9][a-z0-9-]*$') { Fail "ProjectId '$ProjectId' must be lowercase letters, digits and dashes" }
$changed = Edit-File 'default.project.json' '("name"\s*:\s*)"[^"]*"' "`${1}`"$ProjectId`""
$changed = (Edit-File 'default.project.json' '("ProjectId"\s*:\s*)"[^"]*"' "`${1}`"$ProjectId`"") -or $changed
if ($changed) { Ok "ProjectId set to '$ProjectId'" } else { Ok "ProjectId already '$ProjectId'" }
if ($DataStoreName) {
	if ($DataStoreName -notmatch '^[A-Za-z0-9_\-\.]{1,50}$') { Fail "DataStoreName '$DataStoreName' is not a valid DataStore name" }
	if (Edit-File 'src\server\ServerConfig.luau' '(DataStoreName\s*=\s*)"[^"]*"' "`${1}`"$DataStoreName`"") {
		Ok "DataStoreName set to '$DataStoreName'"
	} else { Ok "DataStoreName already '$DataStoreName'" }
} else {
	$current = [regex]::Match([IO.File]::ReadAllText((Join-Path $Root 'src\server\ServerConfig.luau')), 'DataStoreName\s*=\s*"([^"]*)"').Groups[1].Value
	Ok "DataStoreName is '$current' (pass -DataStoreName to change)"
}

if (-not $SkipTools) {
	Step 'Toolchain (rokit install; approve new tools when Rokit asks)'
	Run rokit @('install')
	Ok 'rojo, selene, stylua, wally, wally-package-types, luau-lsp, lune installed'
}

Step 'Packages and type definitions'
if (Has wally) {
	Run wally @('install')
	Ok 'wally install'
	if ((Has rojo) -and (Has wally-package-types)) {
		Run rojo @('sourcemap', 'default.project.json', '-o', 'sourcemap.json')
		if (Test-Path (Join-Path $Root 'Packages')) {
			Run wally-package-types @('--sourcemap', 'sourcemap.json', 'Packages/')
		}
		if (Test-Path (Join-Path $Root 'ServerPackages')) {
			Run wally-package-types @('--sourcemap', 'sourcemap.json', 'ServerPackages/')
		}
		Ok 'wally-package-types'
	} elseif (-not $SkipChecks) {
		Warn 'wally-package-types or rojo missing: run rokit install to export Wally package types'
	}
} elseif ($SkipChecks) {
	Warn 'wally not found: run rokit install, then wally install (the build needs ServerPackages)'
} else { Fail 'wally not found: run rokit install (or pass -SkipChecks); the build needs ServerPackages' }
# Matches the pinned luau-lsp; downloaded every run so a version bump in rokit.toml refreshes it.
$lspVersion = [regex]::Match([IO.File]::ReadAllText((Join-Path $Root 'rokit.toml')), 'luau-lsp@([\d.]+)').Groups[1].Value
Invoke-WebRequest -UseBasicParsing -OutFile (Join-Path $Root 'globalTypes.d.luau') `
	"https://raw.githubusercontent.com/JohnnyMorganz/luau-lsp/$lspVersion/scripts/globalTypes.d.luau"
Ok "Roblox type definitions (luau-lsp $lspVersion)"

Step 'Skills'
$skillsDir = Join-Path $Root '.agents\skills'
$ownedPath = Join-Path $skillsDir '.vendored.json'
$missing = @()
if (Test-Path $ownedPath) {
	$owned = Get-Content $ownedPath -Raw | ConvertFrom-Json
	$missing = @($owned.PSObject.Properties.Name | Where-Object { -not (Test-Path (Join-Path $skillsDir "$_\SKILL.md")) })
}
if (-not (Test-Path $ownedPath) -or $missing.Count -gt 0) {
	if ($missing.Count -gt 0) { Warn "$($missing.Count) vendored skills missing; reinstalling" }
	Run node @('scripts/sync-skills.mjs')
} else {
	Ok "$(@($owned.PSObject.Properties).Count) vendored skills present"
}
if (-not (Test-Path (Join-Path $skillsDir 'roblox-studio-mcp\SKILL.md'))) {
	Warn '.agents\skills\roblox-studio-mcp is missing: copy it from the boilerplate (it is authored, not vendored)'
}

Step 'Agent files (scripts/harness.mjs)'
Run node (@('scripts/harness.mjs') + @($Harness | ForEach-Object { $_ -split ',' } | Where-Object { $_ }))

if (-not $SkipPlugins) {
	Step 'Studio plugins'
	Run rojo @('plugin', 'install')
	Ok 'Rojo plugin'
	$mcpPackage = node -p "require('./team/team.json').mcpServers.robloxstudio.args.find(a => a.startsWith('@chrrxs/'))"
	Run npx @('-y', $mcpPackage, '--install-plugin')
	Ok 'robloxstudio-mcp plugin'
}

Step 'Git'
if (Test-Path (Join-Path $Root '.git')) {
	Ok 'repository already initialized'
} else {
	Run git @('init', '-q', '-b', 'main')
	Ok 'git init (branch main); nothing committed'
}
if (-not (git config user.email)) { Warn 'git identity not set: git config --global user.name "You"; git config --global user.email "you@example.com"' }

if ($CleanTemplate) {
	Step 'Clean template-only files'
	Run node @('scripts/clean-template.mjs')
	Ok 'template-only files removed'
}

if (-not $SkipChecks) {
	Step 'Checks'
	Run node @('scripts/check.mjs')
	Ok 'node scripts/check.mjs'
}

Step 'Done. Next:'
Write-Host @"
    1. Fully close and reopen Roblox Studio (loads both plugins), open your place.
    2. rojo serve        then click Connect in the Rojo plugin.
    3. Fill in the TODOs in studio-profile.md.
    4. Optional: set ROBLOX_OPEN_CLOUD_API_KEY (and ROBLOX_CREATOR_GROUP_ID or ROBLOX_CREATOR_USER_ID)
       before starting your coding agent, for products, settings and uploads.
    5. Start your coding agent here (omp, claude, codex, cursor, agy, opencode); it starts the robloxstudio MCP.
       Codex reads the project config only once you trust the project (it asks; headless: codex exec --trust).
       Wait for the Studio plugin to show Connected.
    6. Models per agent: team\team.json (seats), then node scripts/harness.mjs.
"@
