--!strict
-- Lifecycle host for server-side CollectionService Component factories.
-- Register factories during init(): ComponentService.register(require(...)).

export type ComponentFactory = () -> { Destroy: (self: any) -> () }

local ComponentService = {}

local factories: { ComponentFactory } = {}
local instances: { { Destroy: (self: any) -> () } } = {}

function ComponentService.register(factory: ComponentFactory)
	assert(type(factory) == "function", "ComponentService.register: factory must be a function")
	table.insert(factories, factory)
end

function ComponentService.start()
	for _, create in factories do
		table.insert(instances, create())
	end
end

function ComponentService.destroy()
	for index = #instances, 1, -1 do
		instances[index]:Destroy()
	end
	table.clear(instances)
end

return ComponentService
