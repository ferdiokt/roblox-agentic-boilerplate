--!strict
-- Server-only settings. Never put secrets here: place files and Studio sessions can read them.

return {
	-- The live DataStore. In Studio, DataService swaps it for the `DataStoreOverride` attribute on
	-- ServerStorage (see studio-profile.md); a live server always uses this name.
	DataStoreName = "PlayerData_v1",
}
