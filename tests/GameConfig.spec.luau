--!strict
local GameConfig = require("../src/shared/GameConfig")

return function(t: any)
	t.describe("GameConfig", function()
		t.it("is read-only so tuning cannot drift at runtime", function()
			t.expect(table.isfrozen(GameConfig)).toBe(true)
			t.expect(function()
				(GameConfig :: any).Anything = 1
			end).toThrow()
		end)
	end)
end
