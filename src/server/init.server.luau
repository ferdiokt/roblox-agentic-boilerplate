--!strict
-- Server entry point. Every ModuleScript in Services is a service: a table with optional
-- `init()` (runs first, synchronously, in sorted module-name order) and `start()` (runs after
-- every init, each in its own thread, spawned in sorted order). Services require each other freely;
-- don't do work at require time.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage.Shared.Remotes)

type Service = {
	init: (() -> ())?,
	start: (() -> ())?,
}

Remotes.init()
require(script.DevHooks) -- starts recording funnel timestamps before any player joins

local modules: { ModuleScript } = {}
for _, child in script.Services:GetChildren() do
	if child:IsA("ModuleScript") then
		table.insert(modules, child)
	end
end
table.sort(modules, function(a, b)
	return a.Name < b.Name
end)

local services: { Service } = {}
for _, module in modules do
	table.insert(services, (require :: any)(module))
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
