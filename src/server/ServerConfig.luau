--!strict
-- Server-only settings. Never put secrets here: place files and Studio sessions can read them.

return {
	-- The live DataStore; a live server always uses this name. In Studio, DataService uses
	-- `<DataStoreName>_studio`, or a non-empty `DataStoreOverride` attribute on ServerStorage
	-- (`TestTools.swapStore()`, see studio-profile.md), so a playtest never touches live saves.
	DataStoreName = "PlayerData_v1",
}
