--!strict
-- Runs data migrations from a save's SchemaVersion up to the template's. Pure: no Roblox globals.
-- `migrations[n]` upgrades data from version n-1 to n and mutates `data` in place.
-- On any failure it returns false and leaves SchemaVersion at the last version that fully applied.

local Migration = {}

export type MigrationFn = (data: any) -> ()

local function isVersion(value: any): boolean
	return type(value) == "number" and value == math.floor(value) and value >= 0 and value ~= math.huge
end

function Migration.run(data: { [any]: any }, targetVersion: number, migrations: { [number]: MigrationFn }): boolean
	local current = data.SchemaVersion
	if not isVersion(current) or not isVersion(targetVersion) then
		return false
	end
	if current > targetVersion then
		return false
	end
	for version = current + 1, targetVersion do
		local migrate = migrations[version]
		if type(migrate) ~= "function" then
			return false
		end
		if not pcall(migrate, data) then
			return false
		end
		data.SchemaVersion = version
	end
	return true
end

return table.freeze(Migration)
