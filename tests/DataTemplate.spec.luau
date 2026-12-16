--!strict
local DataTemplate = require("../src/server/DataTemplate")

local function isJsonSafe(value: any): boolean
	local kind = type(value)
	if kind == "number" then
		return value == value and math.abs(value) ~= math.huge
	elseif kind == "string" or kind == "boolean" then
		return true
	elseif kind == "table" then
		for key, child in value do
			if type(key) ~= "string" and type(key) ~= "number" then
				return false
			end
			if not isJsonSafe(child) then
				return false
			end
		end
		return true
	end
	return false
end

return function(t: any)
	t.describe("DataTemplate", function()
		t.it("starts at a positive integer schema version", function()
			local version = DataTemplate.template.SchemaVersion
			t.expect(version >= 1 and version == math.floor(version)).toBe(true)
		end)

		t.it("only holds values a DataStore can save", function()
			t.expect(isJsonSafe(DataTemplate.template)).toBe(true)
		end)

		t.it("exports a frozen, empty migrations table", function()
			t.expect(table.isfrozen(DataTemplate.migrations)).toBe(true)
			t.expect(next(DataTemplate.migrations)).toBe(nil)
		end)

		t.it("is frozen so a service cannot change the shared module", function()
			t.expect(function()
				(DataTemplate :: any).template = {}
			end).toThrow()
		end)
	end)
end
