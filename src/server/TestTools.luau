--!strict
-- Studio verification helper, driven from the robloxstudio MCP (execute_luau in edit mode, or eval_server_runtime):
--   local T = require(game.ServerScriptService.Server.TestTools); return T.status()
-- Edit-mode setup (swapStore / restoreStore / ensureScaffold / removeScaffold) must run before Play.
-- Deliberately does not require DataService, so ProfileStore never loads in edit mode.

local RunService = game:GetService("RunService")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")

local CheckRunner = require(script.Parent.CheckRunner)
local ServerConfig = require(script.Parent.ServerConfig)
local StoreName = require(script.Parent.StoreName)

export type CheckSpec = CheckRunner.CheckSpec
export type RunResult = CheckRunner.RunResult

local OVERRIDE_ATTRIBUTE = "DataStoreOverride" -- same attribute DataService reads, on ServerStorage
local SCAFFOLD_PREFIX = "VerifyScaffold_"
local FLOOR_NAME = SCAFFOLD_PREFIX .. "Floor"
local SPAWN_NAME = SCAFFOLD_PREFIX .. "Spawn"

export type Status = {
	projectId: any,
	isStudio: boolean,
	isRunning: boolean,
	storeName: string,
	override: string?,
	hasDevHooks: boolean,
	hasServerPackages: boolean,
	scaffold: boolean,
}

local function assertEditMode()
	assert(RunService:IsStudio() and not RunService:IsRunning(), "TestTools.swapStore is edit-mode only (before Play)")
end

local function getOverride(): string?
	local value = ServerStorage:GetAttribute(OVERRIDE_ATTRIBUTE)
	if type(value) == "string" and value ~= "" then
		return value
	end
	return nil
end

local function effectiveStoreName(): string
	return StoreName.resolve({
		isStudio = RunService:IsStudio(),
		liveName = ServerConfig.DataStoreName,
		override = getOverride(),
	})
end

local TestTools = {}
local swapCounter = 0

function TestTools.status(): Status
	return {
		projectId = workspace:GetAttribute("ProjectId"),
		isStudio = RunService:IsStudio(),
		isRunning = RunService:IsRunning(),
		storeName = effectiveStoreName(),
		override = getOverride(),
		hasDevHooks = script.Parent:FindFirstChild("DevHooks") ~= nil,
		hasServerPackages = ServerScriptService:FindFirstChild("ServerPackages") ~= nil,
		scaffold = workspace:FindFirstChild(FLOOR_NAME) ~= nil,
	}
end

function TestTools.swapStore(): string
	assertEditMode()
	swapCounter += 1
	local name = `{ServerConfig.DataStoreName}_test{os.time()}_{swapCounter}`
	ServerStorage:SetAttribute(OVERRIDE_ATTRIBUTE, name)
	return name
end

function TestTools.restoreStore(): string
	assertEditMode()
	ServerStorage:SetAttribute(OVERRIDE_ATTRIBUTE, nil)
	return effectiveStoreName()
end

function TestTools.ensureScaffold(): number
	assertEditMode()
	local created = 0
	if workspace:FindFirstChild(FLOOR_NAME) == nil then
		local floor = Instance.new("Part")
		floor.Name = FLOOR_NAME
		floor.Size = Vector3.new(512, 4, 512)
		floor.Position = Vector3.new(0, -2, 0)
		floor.Anchored = true
		floor.Parent = workspace
		created += 1
	end
	if workspace:FindFirstChild(SPAWN_NAME) == nil then
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = SPAWN_NAME
		spawn.Position = Vector3.new(0, 1, 0)
		spawn.Anchored = true
		spawn.Parent = workspace
		created += 1
	end
	return created
end

function TestTools.removeScaffold(): number
	assertEditMode()
	local destroyed = 0
	for _, child in workspace:GetChildren() do
		if string.sub(child.Name, 1, #SCAFFOLD_PREFIX) == SCAFFOLD_PREFIX then
			child:Destroy()
			destroyed += 1
		end
	end
	return destroyed
end

-- One-shot batch assertion helper for eval_server_runtime / Studio MCP verification.
function TestTools.runChecks(checks: { CheckSpec }): RunResult
	assert(RunService:IsStudio(), "TestTools.runChecks only runs in Studio")
	return CheckRunner.run(checks)
end

return table.freeze(TestTools)
