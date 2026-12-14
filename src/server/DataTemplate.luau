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

return table.freeze({
	template = template,
})
