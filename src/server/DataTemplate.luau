--!strict
-- The shape of one player's saved data. Every key a new profile starts with lives in `template`;
-- ProfileStore's Reconcile fills keys added later into older saves. Keep values JSON-safe (no Instances, no NaN).
-- Renaming or retyping an existing key needs a migration keyed on `SchemaVersion` (roblox-data).

export type PlayerData = {
	SchemaVersion: number,
}

local template: PlayerData = {
	SchemaVersion = 1,
}

-- migrations[n] upgrades a save from version n-1 to n, in place (see shared/Kit/Migration). Add one whenever
-- `SchemaVersion` is bumped; a save with a gap or a failing step is refused rather than loaded half-migrated.
local migrations: { [number]: (data: any) -> () } = table.freeze({})

return table.freeze({
	template = template,
	migrations = migrations,
})
