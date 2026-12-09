--!strict
-- Owns which DataStore the game uses. Save/load logic belongs here too once the game has data
-- (load roblox-data first: session locking, retries, schema versions).
--
-- Test safety: in Studio, a non-empty string attribute `DataStoreOverride` on ServerStorage replaces
-- the live store name, so playtests never touch real player data. It is ignored on live servers.

local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")
local ServerStorage = game:GetService("ServerStorage")

local ServerConfig = require(script.Parent.Parent.ServerConfig)

local DataService = {}

function DataService.getStoreName(): string
	if RunService:IsStudio() then
		local override = ServerStorage:GetAttribute("DataStoreOverride")
		if typeof(override) == "string" and override ~= "" then
			return override
		end
	end
	return ServerConfig.DataStoreName
end

function DataService.getStore(): DataStore
	return DataStoreService:GetDataStore(DataService.getStoreName())
end

function DataService.init()
	if RunService:IsStudio() then
		print(`[DataService] DataStore in use: {DataService.getStoreName()}`)
	end
end

return DataService
