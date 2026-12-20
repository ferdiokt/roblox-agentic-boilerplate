--!strict
-- Lifecycle host for client-side CollectionService Component factories.
-- Register factories during init(): ComponentController.register(require(...)).

export type ComponentFactory = () -> { Destroy: (self: any) -> () }

local ComponentController = {}

local factories: { ComponentFactory } = {}
local instances: { { Destroy: (self: any) -> () } } = {}

function ComponentController.register(factory: ComponentFactory)
	assert(type(factory) == "function", "ComponentController.register: factory must be a function")
	table.insert(factories, factory)
end

function ComponentController.start()
	for _, create in factories do
		table.insert(instances, create())
	end
end

function ComponentController.destroy()
	for index = #instances, 1, -1 do
		instances[index]:Destroy()
	end
	table.clear(instances)
end

return ComponentController
