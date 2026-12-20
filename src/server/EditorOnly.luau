--!strict
-- Moves instances tagged "EditorOnly" into ServerStorage.EditorOnly before services start,
-- so authoring-only prefabs and reference models stay editable in Studio without replicating to clients.

local CollectionService = game:GetService("CollectionService")
local ServerStorage = game:GetService("ServerStorage")

local EditorOnly = {
	TAG = "EditorOnly",
}

function EditorOnly.strip(): number
	local tagged = CollectionService:GetTagged(EditorOnly.TAG)
	if #tagged == 0 then
		return 0
	end
	local storage = ServerStorage:FindFirstChild(EditorOnly.TAG)
	if storage == nil then
		local folder = Instance.new("Folder")
		folder.Name = EditorOnly.TAG
		folder.Parent = ServerStorage
		storage = folder
	end
	local moved = 0
	for _, instance in tagged do
		if not instance:IsDescendantOf(storage :: Instance) and not instance:IsDescendantOf(ServerStorage) then
			instance.Parent = storage
			moved += 1
		end
	end
	return moved
end

return table.freeze(EditorOnly)
