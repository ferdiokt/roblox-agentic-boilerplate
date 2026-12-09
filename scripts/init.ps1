<#
.SYNOPSIS
  Initializes a project created from the Roblox omp boilerplate. Safe to run again.

.DESCRIPTION
  1. Checks prerequisites (git, Node.js 20+, Rokit; warns if omp is missing).
  2. Sets the project id in default.project.json and, if given, the DataStore name.
  3. Installs the pinned toolchain (rokit install) and vendored skills if any are missing.
  4. Installs the Rojo and robloxstudio-mcp Studio plugins.
  5. Runs git init if needed (never commits).
  6. Runs the format, lint and build checks.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\init.ps1
  powershell -ExecutionPolicy Bypass -File scripts\init.ps1 -ProjectId tower-heist -DataStoreName TowerHeist_v1
#>
[CmdletBinding()]
param(
	# Identifies this game's place (workspace attribute ProjectId and the Rojo project name). Default: folder name.
	[string]$ProjectId,
	# Live DataStore name in src/server/ServerConfig.luau. Default: leave as is.
	[string]$DataStoreName,
	[switch]$SkipTools,
	[switch]$SkipPlugins,
	[switch]$SkipChecks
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

foreach ($f in 'default.project.json', 'rokit.toml', 'skills.manifest.json', '.omp\config.yml') {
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
if (Has omp) { Ok 'omp found' } else { Warn 'omp not found on PATH: install it before starting the agents' }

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
	Ok 'rojo, selene, stylua, wally, luau-lsp, lune installed'
}

Step 'Skills'
$skillsDir = Join-Path $Root '.omp\skills'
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
	Warn '.omp\skills\roblox-studio-mcp is missing: copy it from the boilerplate (it is authored, not vendored)'
}

if (-not $SkipPlugins) {
	Step 'Studio plugins'
	Run rojo @('plugin', 'install')
	Ok 'Rojo plugin'
	Run npx @('-y', '@chrrxs/robloxstudio-mcp@latest', '--install-plugin')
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

if (-not $SkipChecks) {
	Step 'Checks'
	Run stylua @('--check', 'src')
	Ok 'stylua --check src'
	Run selene @('src')
	Ok 'selene src'
	$out = Join-Path ([IO.Path]::GetTempPath()) "$ProjectId-init-check.rbxl"
	Run rojo @('build', '-o', $out)
	Remove-Item $out -ErrorAction SilentlyContinue
	Ok 'rojo build'
}

Step 'Done. Next:'
Write-Host @"
    1. Fully close and reopen Roblox Studio (loads both plugins), open your place.
    2. rojo serve        then click Connect in the Rojo plugin.
    3. Fill in the TODOs in studio-profile.md.
    4. Optional: set ROBLOX_OPEN_CLOUD_API_KEY (and ROBLOX_CREATOR_GROUP_ID or ROBLOX_CREATOR_USER_ID)
       before starting omp, for products, settings and uploads.
    5. omp             the robloxstudio MCP starts from .omp\mcp.json; wait for the plugin to show Connected.
    6. Models per agent: .omp\config.yml (modelRoles).
"@
