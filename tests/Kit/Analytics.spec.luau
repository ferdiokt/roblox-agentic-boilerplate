--!strict
local Analytics = require("../../src/server/Kit/Analytics")

return function(t: any)
	local function fake(failing: boolean?)
		local calls: { { any } } = {}
		local service = {
			LogCustomEvent = function(_self: any, player: any, name: string, value: number?, fields: any?)
				if failing then
					error("service down")
				end
				table.insert(calls, { player, name, value, fields })
			end,
		}
		return service, calls
	end

	t.describe("Analytics", function()
		t.it("forwards valid arguments exactly", function()
			local service, calls = fake()
			local fields = { CustomField01 = "Stage - One", CustomField02 = 2, CustomField03 = true }
			t.expect(Analytics.new(service):logCustomEvent("p1", "Level", 3, fields)).toBe(true)
			t.expect(#calls).toBe(1)
			t.expect(calls[1][1]).toBe("p1")
			t.expect(calls[1][2]).toBe("Level")
			t.expect(calls[1][3]).toBe(3)
			t.expect(calls[1][4]).toBe(fields)
		end)

		t.it("accepts nil value and fields", function()
			local service, calls = fake()
			t.expect(Analytics.new(service):logCustomEvent("p1", "Start")).toBe(true)
			t.expect(#calls).toBe(1)
		end)

		t.it("rejects invalid input without calling the service", function()
			local service, calls = fake()
			local logger = Analytics.new(service)
			t.expect(logger:logCustomEvent("p1", "")).toBe(false)
			t.expect(logger:logCustomEvent("p1", 5 :: any)).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", 0 / 0)).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", math.huge)).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", "x" :: any)).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", 1, { [1] = "a" } :: any)).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", 1, { CustomField01 = {} } :: any)).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", 1, { stage = "one" })).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", 1, { CustomField04 = "x" })).toBe(false)
			t.expect(logger:logCustomEvent("p1", "E", 1, "x" :: any)).toBe(false)
			t.expect(#calls).toBe(0)
		end)

		t.it("returns false when the service errors", function()
			local service = fake(true)
			t.expect(Analytics.new(service):logCustomEvent("p1", "E", 1)).toBe(false)
		end)
	end)
end
