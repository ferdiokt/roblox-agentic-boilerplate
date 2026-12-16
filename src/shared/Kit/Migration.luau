--!strict
-- Runs data migrations from a save's SchemaVersion up to the template's. Pure: no Roblox globals.
-- `migrations[n]` upgrades data from version n-1 to n and mutates `data` in place.
--
-- Contract: each step is all-or-nothing. Before a step the data is snapshotted; if the step is
-- missing or throws, `data` is restored in place to the snapshot, so it holds exactly the last version
-- that fully applied (SchemaVersion included) and no half-applied edits. Returns false in that case.
-- Invalid versions, or data newer than the target, return false without touching `data`.
-- Data must be plain tables (JSON-safe, no cycles).

local Migration = {}

export type MigrationFn = (data: any) -> ()

-- The part of a ProfileStore profile that upgradeProfile touches.
export type Profile = {
	Data: any,
	Reconcile: (self: any) -> (),
}

local function isVersion(value: any): boolean
	return type(value) == "number" and value == math.floor(value) and value >= 0 and value ~= math.huge
end

local function deepCopy(value: any): any
	if type(value) ~= "table" then
		return value
	end
	local copy = {}
	for key, child in value do
		copy[key] = deepCopy(child)
	end
	return copy
end

local function restore(data: { [any]: any }, snapshot: { [any]: any })
	for key in data do
		data[key] = nil
	end
	for key, child in snapshot do
		data[key] = child
	end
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
		local snapshot = deepCopy(data)
		if not pcall(migrate, data) then
			restore(data, snapshot)
			return false
		end
		data.SchemaVersion = version
	end
	return true
end

-- Load-time upgrade: run the migrations on `profile.Data`, then `profile:Reconcile()` to fill keys the template
-- gained since. Migrations go first so a step sees the save as stored: a rename still finds the old key before
-- Reconcile fills the new key with its default. On failure Reconcile is not called, so the data stays exactly as
-- `run` left it (the last fully applied version) and a save of it writes no template defaults.
function Migration.upgradeProfile(
	profile: Profile,
	targetVersion: number,
	migrations: { [number]: MigrationFn }
): boolean
	if not Migration.run(profile.Data, targetVersion, migrations) then
		return false
	end
	profile:Reconcile()
	return true
end

return table.freeze(Migration)
