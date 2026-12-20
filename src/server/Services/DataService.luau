--!strict
-- Owns player saves (ProfileStore: session locking, autosave, save on leave/shutdown), per-owner
-- client replication (Replica), and which DataStore the game uses.
--
-- Test safety: in Studio the store is `<DataStoreName>_studio` unless a non-empty string attribute
-- `DataStoreOverride` on ServerStorage names another. Live servers always use `DataStoreName`.
-- When Studio has no DataStore API access and no override is set, DataService falls back to
-- `ProfileStore.Mock` (in-memory only, warns once) so unpublished places stay playable.
--
-- Usage from other services:
--   DataService.get(player)                  -- the live data table, or nil until loaded / after release
--   DataService.set(player, path, value)     -- updates profile data AND replicates the delta to the owner
--   DataService.getReplica(player)           -- per-owner Replica for SetValues / TableInsert / TableRemove
--   DataService.onLoaded(cb)                 -- fires for loaded players now and on every future load
--   DataService.onReleasing(cb)              -- fires once before final save (leave or shutdown; do not yield)
--   DataService.requestSave(player)          -- requests an immediate asynchronous save
--   DataService.waitForSave(player, pred, t) -- saves and waits until LastSavedData satisfies `pred`

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")

local DataTemplate = require(script.Parent.Parent.DataTemplate)
local Migration = require(game:GetService("ReplicatedStorage").Shared.Kit.Migration)
local ReplicaServer = require(ServerScriptService.ReplicaServer)
local ServerConfig = require(script.Parent.Parent.ServerConfig)
local SessionLoader = require(script.Parent.Parent.SessionLoader)
local StoreName = require(script.Parent.Parent.StoreName)

type PlayerData = DataTemplate.PlayerData
type Path = { string | number }
type Connection = { Disconnect: (self: any) -> () }

export type Replica = {
	Data: PlayerData,
	Set: (self: Replica, path: Path, value: any) -> (),
	SetValues: (self: Replica, path: Path, values: { [string]: any }) -> (),
	TableInsert: (self: Replica, path: Path, value: any, index: number?) -> number,
	TableRemove: (self: Replica, path: Path, index: number) -> any,
	Subscribe: (self: Replica, player: Player) -> (),
	Destroy: (self: Replica) -> (),
}

type SignalLike<T...> = {
	Connect: (self: any, listener: (T...) -> ()) -> Connection,
}

type Profile = {
	Data: PlayerData,
	LastSavedData: PlayerData,
	AddUserId: (self: Profile, userId: number) -> (),
	Reconcile: (self: Profile) -> (),
	IsActive: (self: Profile) -> boolean,
	Save: (self: Profile) -> (),
	EndSession: (self: Profile) -> (),
	OnAfterSave: SignalLike<PlayerData>,
	OnLastSave: SignalLike<string>,
	OnSessionEnd: SignalLike<>,
}

type StoreLike = {
	StartSessionAsync: (self: StoreLike, key: string, params: { Cancel: () -> boolean }) -> Profile?,
}

type ProfileStoreHandle = StoreLike & {
	Mock: StoreLike,
}

type ProfileStoreModule = {
	New: (name: string, template: PlayerData) -> ProfileStoreHandle,
}

local ProfileStore = require(ServerScriptService.ServerPackages.ProfileStore) :: ProfileStoreModule

type LifecycleCallback = (player: Player, data: PlayerData) -> ()

local KICK_LOAD_FAILED = "Your data could not be loaded, so you were removed to protect your progress. Please rejoin."
local KICK_SESSION_ENDED = "Your data session ended (you may have joined another server). Please rejoin."
local LOAD_MAX_ATTEMPTS = 3
local LOAD_RETRY_BASE_DELAY = 1
local DEFAULT_WAIT_FOR_SAVE_SECONDS = 25
local REPLICA_TOKEN_NAME = "PlayerData"

local DataService = {}

local store: StoreLike? = nil
local activeStoreName: string? = nil -- fixed at init: ProfileStore keeps the store it was created with
local usingMockStore = false
local replicaToken: any = nil
local profiles: { [Player]: Profile } = {}
local replicas: { [Player]: Replica } = {}
local releasing: { [Player]: boolean } = {}
local loadedCallbacks: { LifecycleCallback } = {}
local releasingCallbacks: { LifecycleCallback } = {}
local connections: { Connection } = {}
local stopped = false

-- The store this server saves to. After init it is the store ProfileStore actually uses, even if the
-- override attribute changes later; before init (e.g. required from an edit-mode command) it resolves from live inputs.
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

function DataService.isMock(): boolean
	return usingMockStore
end

function DataService.get(player: Player): PlayerData?
	local profile = profiles[player]
	return if profile then profile.Data else nil
end

function DataService.getReplica(player: Player): Replica?
	if profiles[player] == nil then
		return nil
	end
	return replicas[player]
end

function DataService.set(player: Player, path: Path, value: any): boolean
	local replica = DataService.getReplica(player)
	if not replica or #path == 0 then
		return false
	end
	if type(value) ~= "table" then
		local parent: any = replica.Data
		for index = 1, #path - 1 do
			parent = if type(parent) == "table" then parent[path[index]] else nil
		end
		if type(parent) == "table" and parent[path[#path]] == value then
			return true
		end
	end
	replica:Set(path, value)
	return true
end

function DataService.onLoaded(callback: LifecycleCallback)
	table.insert(loadedCallbacks, callback)
	for player, profile in profiles do
		task.spawn(callback, player, profile.Data)
	end
end

function DataService.onReleasing(callback: LifecycleCallback)
	table.insert(releasingCallbacks, callback)
end

function DataService.requestSave(player: Player): boolean
	local profile = profiles[player]
	if not profile or not profile:IsActive() then
		return false
	end
	profile:Save()
	return true
end

-- Saves and waits until `predicate(profile.LastSavedData)` returns true, the session ends, or `timeoutSeconds` elapses.
function DataService.waitForSave(
	player: Player,
	predicate: (snapshot: PlayerData) -> boolean,
	timeoutSeconds: number?
): boolean
	local profile = profiles[player]
	if not profile or not profile:IsActive() then
		return false
	end
	local okInitial, matchedInitial = pcall(predicate, profile.LastSavedData)
	if okInitial and matchedInitial == true then
		return true
	end

	local waitLimit = timeoutSeconds or DEFAULT_WAIT_FOR_SAVE_SECONDS
	local saved = false
	local finished = false
	local waitingThread = coroutine.running()

	local function resume()
		if finished then
			return
		end
		finished = true
		if coroutine.status(waitingThread) == "suspended" then
			task.spawn(waitingThread)
		end
	end

	local afterSaveConn = profile.OnAfterSave:Connect(function(lastSavedData: PlayerData)
		local ok, matched = pcall(predicate, lastSavedData)
		if ok and matched == true then
			saved = true
			resume()
		end
	end)
	local sessionEndConn = profile.OnSessionEnd:Connect(function()
		resume()
	end)

	profile:Save()
	local timeoutThread = task.delay(waitLimit, resume)
	if not finished then
		coroutine.yield()
	end

	if coroutine.status(timeoutThread) == "suspended" then
		task.cancel(timeoutThread)
	end
	afterSaveConn:Disconnect()
	sessionEndConn:Disconnect()
	return saved
end

local function removeReplica(player: Player)
	local replica = replicas[player]
	replicas[player] = nil
	if replica then
		replica:Destroy()
	end
end

local function fireReleasing(player: Player, profile: Profile)
	if releasing[player] then
		return
	end
	releasing[player] = true
	for _, callback in releasingCallbacks do
		local ok, err = (pcall :: any)(callback, player, profile.Data)
		if not ok then
			warn(`[DataService] onReleasing handler failed for {player.UserId}: {err}`)
		end
	end
end

local function selectStore(name: string, override: any): (StoreLike, boolean)
	local handle = ProfileStore.New(name, DataTemplate.template)
	local hasOverride = type(override) == "string" and override ~= ""
	if RunService:IsStudio() and not hasOverride then
		local hasAccess = pcall(function()
			DataStoreService:GetDataStore(name):GetAsync("__access_probe")
		end)
		if not hasAccess then
			warn(
				"[DataService] Studio DataStore access unavailable; using ProfileStore.Mock (data resets when Play stops). Enable Studio Access to API Services to test saving."
			)
			return handle.Mock, true
		end
	end
	return handle, false
end

local function loadPlayer(player: Player)
	local activeStore = store
	if stopped or not activeStore or profiles[player] then
		return
	end

	local profile: Profile? = SessionLoader.load({
		maxAttempts = LOAD_MAX_ATTEMPTS,
		baseDelay = LOAD_RETRY_BASE_DELAY,
		isConnected = function()
			return not stopped and player.Parent == Players
		end,
		startSession = function(): Profile?
			return activeStore:StartSessionAsync(`Player_{player.UserId}`, {
				Cancel = function()
					return stopped or player.Parent ~= Players
				end,
			})
		end,
		wait = function(seconds: number)
			task.wait(seconds)
		end,
	})

	if stopped or player.Parent ~= Players then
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

	profile.OnLastSave:Connect(function(_reason: string)
		if profiles[player] == profile then
			fireReleasing(player, profile)
		end
	end)
	profile.OnSessionEnd:Connect(function()
		if profiles[player] ~= profile then
			return
		end
		profiles[player] = nil
		releasing[player] = nil
		removeReplica(player)
		if not stopped and player.Parent == Players then
			player:Kick(KICK_SESSION_ENDED)
		end
	end)

	if not profile:IsActive() then
		player:Kick(KICK_SESSION_ENDED)
		return
	end

	profiles[player] = profile

	local replica: Replica = ReplicaServer.New({
		Token = replicaToken,
		Tags = { Player = player },
		Data = profile.Data,
	}) :: any
	replicas[player] = replica
	if ReplicaServer.ReadyPlayers[player] then
		replica:Subscribe(player)
	end

	for _, callback in loadedCallbacks do
		task.spawn(callback, player, profile.Data)
	end
end

local function releasePlayer(player: Player)
	local profile = profiles[player]
	if not profile then
		return
	end
	fireReleasing(player, profile)
	profiles[player] = nil
	releasing[player] = nil
	removeReplica(player)
	profile:EndSession()
end

function DataService.init()
	stopped = false
	replicaToken = ReplicaServer.Token(REPLICA_TOKEN_NAME)
	local override = ServerStorage:GetAttribute("DataStoreOverride")
	local name = StoreName.resolve({
		isStudio = RunService:IsStudio(),
		liveName = ServerConfig.DataStoreName,
		override = override,
	})
	activeStoreName = name
	if RunService:IsStudio() then
		print(`[DataService] DataStore in use: {name}`)
	end
	local selected, isMock = selectStore(name, override)
	store = selected
	usingMockStore = isMock
end

function DataService.start()
	table.insert(
		connections,
		ReplicaServer.NewReadyPlayer:Connect(function(player: Player)
			local replica = replicas[player]
			if replica then
				replica:Subscribe(player)
			end
		end)
	)
	table.insert(connections, Players.PlayerAdded:Connect(loadPlayer))
	table.insert(connections, Players.PlayerRemoving:Connect(releasePlayer))
	for _, player in Players:GetPlayers() do
		task.spawn(loadPlayer, player)
	end
end

function DataService.destroy()
	stopped = true
	for _, connection in connections do
		connection:Disconnect()
	end
	table.clear(connections)
	local activePlayers: { Player } = {}
	for player in profiles do
		table.insert(activePlayers, player)
	end
	for _, player in activePlayers do
		releasePlayer(player)
	end
end

return DataService
