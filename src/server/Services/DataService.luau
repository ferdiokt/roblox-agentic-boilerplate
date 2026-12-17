--!strict
-- Owns player saves (ProfileStore: session locking, autosave, save on leave/shutdown) and which
-- DataStore the game uses.
--
-- Test safety: in Studio the store is `<DataStoreName>_studio` unless a non-empty string attribute
-- `DataStoreOverride` on ServerStorage names another. Live servers always use `DataStoreName`.
--
-- Usage from other services:
--   DataService.get(player)            -- the live data table, or nil until loaded / after release
--   DataService.onLoaded(function(player, data) ... end)  -- runs for loaded players now and every later load
-- Mutate the returned table in place; ProfileStore saves it. Never keep it after the player leaves.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")

local DataTemplate = require(script.Parent.Parent.DataTemplate)
local Migration = require(ReplicatedStorage.Shared.Kit.Migration)
local ServerConfig = require(script.Parent.Parent.ServerConfig)
local SessionLoader = require(script.Parent.Parent.SessionLoader)
local StoreName = require(script.Parent.Parent.StoreName)

type PlayerData = DataTemplate.PlayerData

-- Wally link modules don't pass the package's exported types, so declare the slice of ProfileStore used here.
type Profile = {
	Data: PlayerData,
	AddUserId: (self: Profile, userId: number) -> (),
	Reconcile: (self: Profile) -> (),
	EndSession: (self: Profile) -> (),
	OnSessionEnd: { Connect: (self: any, listener: () -> ()) -> any },
}
type Store = {
	StartSessionAsync: (self: Store, key: string, params: { Cancel: () -> boolean }) -> Profile?,
}
type ProfileStoreModule = {
	New: (name: string, template: PlayerData) -> Store,
}

local ProfileStore = require(ServerScriptService.ServerPackages.ProfileStore) :: ProfileStoreModule

type LoadedCallback = (player: Player, data: PlayerData) -> ()

local KICK_LOAD_FAILED = "Your data could not be loaded, so you were removed to protect your progress. Please rejoin."
local KICK_SESSION_ENDED = "Your data session ended (you may have joined another server). Please rejoin."
local LOAD_MAX_ATTEMPTS = 3
local LOAD_RETRY_BASE_DELAY = 1

local DataService = {}

local store: Store? = nil
local activeStoreName: string? = nil -- fixed at init: ProfileStore keeps the store it was created with
local profiles: { [Player]: Profile } = {}
local loadedCallbacks: { LoadedCallback } = {}

-- The store this server saves to. After init it is the store ProfileStore actually uses, even if the
-- override attribute changes later; before init (e.g. required from an edit-mode command) it resolves the name from the live inputs.
function DataService.getStoreName(): string
	if activeStoreName then
		return activeStoreName
	end
	return StoreName.resolve({
		isStudio = RunService:IsStudio(),
		liveName = ServerConfig.DataStoreName,
		override = ServerStorage:GetAttribute("DataStoreOverride"),
	})
end

function DataService.get(player: Player): PlayerData?
	local profile = profiles[player]
	return if profile then profile.Data else nil
end

function DataService.onLoaded(callback: LoadedCallback)
	table.insert(loadedCallbacks, callback)
	for player, profile in profiles do
		task.spawn(callback, player, profile.Data)
	end
end

local function loadPlayer(player: Player)
	local activeStore = store
	assert(activeStore, "DataService.init has not run")

	local profile: Profile? = SessionLoader.load({
		maxAttempts = LOAD_MAX_ATTEMPTS,
		baseDelay = LOAD_RETRY_BASE_DELAY,
		isConnected = function()
			return player.Parent == Players
		end,
		startSession = function(): Profile?
			return activeStore:StartSessionAsync(`Player_{player.UserId}`, {
				Cancel = function()
					return player.Parent ~= Players
				end,
			})
		end,
		wait = function(seconds: number)
			task.wait(seconds)
		end,
	})

	if player.Parent ~= Players then
		if profile then
			profile:EndSession()
		end
		return
	end
	if not profile then
		player:Kick(KICK_LOAD_FAILED)
		return
	end

	profile:AddUserId(player.UserId) -- erasure requests (GDPR) can find this key
	-- Migrations run before Reconcile, so a rename step still sees the old key. A failed step is rolled back in place
	-- and Reconcile is skipped, so the EndSession save below persists neither a half-applied step nor template defaults.
	if not Migration.upgradeProfile(profile, DataTemplate.template.SchemaVersion, DataTemplate.migrations) then
		profile:EndSession()
		player:Kick(KICK_LOAD_FAILED)
		return
	end
	profile.OnSessionEnd:Connect(function()
		profiles[player] = nil
		player:Kick(KICK_SESSION_ENDED)
	end)

	profiles[player] = profile
	for _, callback in loadedCallbacks do
		task.spawn(callback, player, profile.Data)
	end
end

local function releasePlayer(player: Player)
	local profile = profiles[player]
	if profile then
		profiles[player] = nil
		profile:EndSession()
	end
end

function DataService.init()
	local name = DataService.getStoreName()
	activeStoreName = name
	if RunService:IsStudio() then
		print(`[DataService] DataStore in use: {name}`)
	end
	store = ProfileStore.New(name, DataTemplate.template)
end

function DataService.start()
	Players.PlayerAdded:Connect(loadPlayer)
	Players.PlayerRemoving:Connect(releasePlayer)
	for _, player in Players:GetPlayers() do
		task.spawn(loadPlayer, player)
	end
end

return DataService
