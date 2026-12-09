--!strict
-- Server entry point. Every ModuleScript in Services is a service: a table with optional
-- `init()` (runs first, synchronously, in no particular order) and `start()` (runs after every init,
-- each in its own thread). Services require each other freely; don't do work at require time.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage.Shared.Remotes)

type Service = {
	init: (() -> ())?,
	start: (() -> ())?,
}

Remotes.init()
require(script.DevHooks) -- starts recording funnel timestamps before any player joins

local services: { [string]: Service } = {}
for _, module in script.Services:GetChildren() do
	if module:IsA("ModuleScript") then
		services[module.Name] = (require :: any)(module)
	end
end

for _, service in services do
	if service.init then
		service.init()
	end
end

for _, service in services do
	if service.start then
		task.spawn(service.start)
	end
end
