--!strict
-- Client entry point. Every ModuleScript in Controllers is a controller with optional `init()` and
-- `start()` (sorted module-name order), same lifecycle as server services. One controller per screen or client system.

type Controller = {
	init: (() -> ())?,
	start: (() -> ())?,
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

local controllers: { Controller } = {}
for _, module in modules do
	table.insert(controllers, (require :: any)(module))
end

for _, controller in controllers do
	if controller.init then
		controller.init()
	end
end

for _, controller in controllers do
	if controller.start then
		task.spawn(controller.start)
	end
end
