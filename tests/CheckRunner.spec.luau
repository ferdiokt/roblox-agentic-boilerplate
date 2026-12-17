--!strict
local CheckRunner = require("../src/server/CheckRunner")

return function(t: any)
	t.describe("CheckRunner.run", function()
		t.it("passes when all checks return true", function()
			local res = CheckRunner.run({
				{
					name = "a",
					fn = function()
						return true
					end,
				},
				{
					name = "b",
					fn = function()
						return true, "ignored detail"
					end,
				},
			})
			t.expect(res.ok).toBe(true)
			t.expect(res.passed).toBe(2)
			t.expect(res.failed).toEqual({})
		end)

		t.it("collects false returns and thrown errors without aborting remaining checks", function()
			local res = CheckRunner.run({
				{
					name = "returns-false-with-detail",
					fn = function()
						return false, "coins stayed 0"
					end,
				},
				{
					name = "throws",
					fn = function()
						error("boom")
					end,
				},
				{
					name = "returns-false-default",
					fn = function()
						return false
					end,
				},
				{
					name = "still-runs",
					fn = function()
						return true
					end,
				},
			})
			t.expect(res.ok).toBe(false)
			t.expect(res.passed).toBe(1)
			t.expect(#res.failed).toBe(3)
			t.expect(res.failed[1]).toEqual({ name = "returns-false-with-detail", detail = "coins stayed 0" })
			t.expect(res.failed[2].name).toBe("throws")
			t.expect(string.find(res.failed[2].detail, "boom", 1, true) ~= nil).toBe(true)
			t.expect(res.failed[3]).toEqual({ name = "returns-false-default", detail = "check returned false" })
		end)

		t.it("handles empty and malformed entries safely", function()
			local empty = CheckRunner.run({})
			t.expect(empty).toEqual({ ok = true, passed = 0, failed = {} })

			local malformed = CheckRunner.run({ { name = "bad" } :: any })
			t.expect(malformed.ok).toBe(false)
			t.expect(malformed.failed[1].name).toBe("bad")
		end)
	end)
end
