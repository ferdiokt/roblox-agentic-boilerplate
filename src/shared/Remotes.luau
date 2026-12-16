--!strict
-- The one list of remotes. The server creates them (Remotes.init in the server bootstrap); clients
-- wait for them. Add an entry here, then validate every argument on the server (roblox-networking).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

type Kind = "RemoteEvent" | "UnreliableRemoteEvent" | "RemoteFunction"

local DEFINITIONS: { [string]: Kind } = {
	-- PurchaseItem = "RemoteEvent",
	-- GENERATED REMOTES (new.mjs inserts here)
}

local FOLDER_NAME = "Remotes"

local Remotes = {}

function Remotes.init()
	assert(RunService:IsServer(), "Remotes.init runs on the server")
	local folder = Instance.new("Folder")
	folder.Name = FOLDER_NAME
	for name, kind in DEFINITIONS do
		local remote = Instance.new(kind)
		remote.Name = name
		remote.Parent = folder
	end
	folder.Parent = ReplicatedStorage
end

function Remotes.get(name: string): Instance
	assert(DEFINITIONS[name], `Remotes: "{name}" is not defined in Remotes.luau`)
	local folder = if RunService:IsServer()
		then ReplicatedStorage:FindFirstChild(FOLDER_NAME)
		else ReplicatedStorage:WaitForChild(FOLDER_NAME)
	assert(folder, "Remotes.init has not run")
	return if RunService:IsServer() then folder:FindFirstChild(name) :: Instance else folder:WaitForChild(name)
end

function Remotes.event(name: string): RemoteEvent
	return Remotes.get(name) :: RemoteEvent
end

function Remotes.unreliable(name: string): UnreliableRemoteEvent
	return Remotes.get(name) :: UnreliableRemoteEvent
end

function Remotes.func(name: string): RemoteFunction
	return Remotes.get(name) :: RemoteFunction
end

return Remotes
