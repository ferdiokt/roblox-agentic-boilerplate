--!strict
local StoreName = require("../src/server/StoreName")

return function(t: any)
	t.describe("StoreName.resolve", function()
		t.it("ignores the override on live servers", function()
			t.expect(
				StoreName.resolve({ isStudio = false, liveName = "PlayerData_v1", override = "PlayerData_v1_test1" })
			)
				.toBe("PlayerData_v1")
		end)
		t.it("uses a non-empty string override in Studio", function()
			t.expect(
				StoreName.resolve({ isStudio = true, liveName = "PlayerData_v1", override = "PlayerData_v1_test1" })
			)
				.toBe("PlayerData_v1_test1")
			t.expect(StoreName.resolve({ isStudio = true, liveName = "Foo", override = "other" })).toBe("other")
		end)
		t.it("defaults Studio to the _studio store without a valid override", function()
			for _, override in { "", 42 } do
				t.expect(StoreName.resolve({ isStudio = true, liveName = "PlayerData_v1", override = override }))
					.toBe("PlayerData_v1_studio")
			end
			t.expect(StoreName.resolve({ isStudio = true, liveName = "PlayerData_v1", override = nil }))
				.toBe("PlayerData_v1_studio")
		end)
		t.it("is frozen", function()
			t.expect(table.isfrozen(StoreName)).toBe(true)
		end)
	end)
end
