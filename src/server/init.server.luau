--!strict
-- Server entry point. Every ModuleScript in Services is a service: a table with optional
-- `init()` (runs first, synchronously, in sorted module-name order), `start()` (runs after
-- every init, each in its own thread, spawned in sorted order), and `destroy()` (runs in
-- reverse order on BindToClose or after a startup failure). Services require each other freely;
-- don't do work at require time.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local EditorOnly = require(script.EditorOnly)
local Remotes = require(ReplicatedStorage.Shared.Remotes)

type Service = {
	init: (() -> ())?,
	start: (() -> ())?,
	destroy: (() -> ())?,
}

type LoadedService = {
	name: string,
	service: Service,
}

EditorOnly.strip()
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

local initialized: { LoadedService } = {}
local destroyed = false

local function destroyAll()
	if destroyed then
		return
	end
	destroyed = true
	for index = #initialized, 1, -1 do
		local entry = initialized[index]
		local destroy = entry.service.destroy
		if destroy then
			local ok, message = (xpcall :: any)(destroy, debug.traceback)
			if not ok then
				warn(`[{entry.name}.destroy] {message}`)
			end
		end
	end
	table.clear(initialized)
end

game:BindToClose(destroyAll)

local services: { LoadedService } = {}
local activeName = "unknown"
local phase = "require"
local ok, message = xpcall(function()
	for _, module in modules do
		activeName = module.Name
		table.insert(services, {
			name = module.Name,
			service = (require :: any)(module),
		})
	end
	phase = "init"
	for _, entry in services do
		activeName = entry.name
		table.insert(initialized, entry)
		if entry.service.init then
			entry.service.init()
		end
	end
end, debug.traceback)

if not ok then
	destroyAll()
	error(`[{activeName}.{phase}] {message}`, 0)
end

phase = "start"
for _, entry in services do
	if entry.service.start then
		task.spawn(function()
			local started, err = (xpcall :: any)(entry.service.start, debug.traceback)
			if not started then
				warn(`[{entry.name}.{phase}] {err}`)
			end
		end)
	end
end

script:SetAttribute("Ready", true)
