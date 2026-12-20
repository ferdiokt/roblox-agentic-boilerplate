--!strict
-- Read-only client view of the local player's replicated PlayerData Replica.
-- Server owns all mutations via DataService.set / DataService.getReplica.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local ReplicaClient = require(ReplicatedStorage.ReplicaClient)
local Signal = require(ReplicatedStorage.Packages.Signal)

type Path = { string | number }
export type Connection = { Disconnect: (self: any) -> () }

local REPLICA_TOKEN_NAME = "PlayerData"

local DataController = {
	Loaded = Signal.new(),
}

local replica: any = nil
local connections: { Connection } = {}

local function readPath(data: any, path: Path): any
	local value = data
	for _, key in path do
		if type(value) ~= "table" then
			return nil
		end
		value = value[key]
	end
	return value
end

local function pathsOverlap(changed: { any }, path: Path): boolean
	for index = 1, math.min(#changed, #path) do
		if changed[index] ~= path[index] then
			return false
		end
	end
	return true
end

function DataController.init() end

function DataController.start()
	table.insert(
		connections,
		ReplicaClient.OnNew(REPLICA_TOKEN_NAME, function(newReplica: any)
			if newReplica.Tags.Player ~= Players.LocalPlayer then
				return
			end
			replica = newReplica
			DataController.Loaded:Fire(newReplica.Data)
		end)
	)
	ReplicaClient.RequestData()
end

function DataController.isLoaded(): boolean
	return replica ~= nil
end

function DataController.get(path: Path?): any
	local current = replica
	if not current then
		return nil
	end
	return if path then readPath(current.Data, path) else current.Data
end

-- Calls `callback(value)` once loaded and after any replicated change at, above, or below `path`.
function DataController.observe(path: Path, callback: (value: any) -> ()): Connection
	local active = true
	local changeConn: Connection? = nil
	local loadedConn: Connection? = nil

	local function watch(current: any)
		callback(readPath(current.Data, path))
		changeConn = current:OnChange(function(_action: string, changedPath: { any })
			if active and pathsOverlap(changedPath, path) then
				callback(readPath(current.Data, path))
			end
		end)
	end

	local current = replica
	if current then
		watch(current)
	else
		loadedConn = DataController.Loaded:Connect(function()
			if loadedConn then
				loadedConn:Disconnect()
				loadedConn = nil
			end
			local loaded = replica
			if active and loaded then
				watch(loaded)
			end
		end)
	end

	return {
		Disconnect = function(_self: any)
			active = false
			if loadedConn then
				loadedConn:Disconnect()
				loadedConn = nil
			end
			if changeConn then
				changeConn:Disconnect()
				changeConn = nil
			end
		end,
	}
end

function DataController.destroy()
	for _, connection in connections do
		connection:Disconnect()
	end
	table.clear(connections)
	replica = nil
end

return DataController
