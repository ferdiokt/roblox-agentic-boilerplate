--!strict
-- Client entry point. Every ModuleScript in Controllers is a controller with optional `init()`,
-- `start()`, and `destroy()` (sorted module-name order; reverse teardown on Destroying or startup
-- failure), same lifecycle as server services. One controller per screen or client system.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

ReplicatedStorage:WaitForChild("Packages")
ReplicatedStorage:WaitForChild("ReplicaShared")
ReplicatedStorage:WaitForChild("ReplicaClient")

type Controller = {
	init: (() -> ())?,
	start: (() -> ())?,
	destroy: (() -> ())?,
}

type LoadedController = {
	name: string,
	controller: Controller,
}

local modules: { ModuleScript } = {}
for _, child in script.Controllers:GetChildren() do
	if child:IsA("ModuleScript") then
		table.insert(modules, child)
	end
end
table.sort(modules, function(a, b)
	return a.Name < b.Name
end)

local initialized: { LoadedController } = {}
local destroyed = false

local function destroyAll()
	if destroyed then
		return
	end
	destroyed = true
	for index = #initialized, 1, -1 do
		local entry = initialized[index]
		local destroy = entry.controller.destroy
		if destroy then
			local ok, message = (xpcall :: any)(destroy, debug.traceback)
			if not ok then
				warn(`[{entry.name}.destroy] {message}`)
			end
		end
	end
	table.clear(initialized)
end

script.Destroying:Connect(destroyAll)

local controllers: { LoadedController } = {}
local activeName = "unknown"
local phase = "require"
local ok, message = xpcall(function()
	for _, module in modules do
		activeName = module.Name
		table.insert(controllers, {
			name = module.Name,
			controller = (require :: any)(module),
		})
	end
	phase = "init"
	for _, entry in controllers do
		activeName = entry.name
		table.insert(initialized, entry)
		if entry.controller.init then
			entry.controller.init()
		end
	end
end, debug.traceback)

if not ok then
	destroyAll()
	error(`[{activeName}.{phase}] {message}`, 0)
end

phase = "start"
for _, entry in controllers do
	if entry.controller.start then
		task.spawn(function()
			local started, err = (xpcall :: any)(entry.controller.start, debug.traceback)
			if not started then
				warn(`[{entry.name}.{phase}] {err}`)
			end
		end)
	end
end

script:SetAttribute("Ready", true)
