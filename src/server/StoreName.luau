--!strict
-- Pure DataStore-name rule (no Roblox imports so Lune can test it). Live servers always use the live
-- name; Studio uses a valid override, else "<live>_studio" so playtests never touch real player data.

export type Input = {
	isStudio: boolean,
	liveName: string,
	override: any,
}

local StoreName = {}

function StoreName.resolve(input: Input): string
	if not input.isStudio then
		return input.liveName
	end
	local override = input.override
	if type(override) == "string" and override ~= "" then
		return override
	end
	return input.liveName .. "_studio"
end

return table.freeze(StoreName)
