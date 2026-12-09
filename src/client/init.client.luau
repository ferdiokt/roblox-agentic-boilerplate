--!strict
-- Client entry point. Every ModuleScript in Controllers is a controller with optional `init()` and
-- `start()`, same lifecycle as server services. One controller per screen or client system.

type Controller = {
	init: (() -> ())?,
	start: (() -> ())?,
}

local controllers: { [string]: Controller } = {}
for _, module in script.Controllers:GetChildren() do
	if module:IsA("ModuleScript") then
		controllers[module.Name] = (require :: any)(module)
	end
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
