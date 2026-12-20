--!strict
local RateLimit = require("../../src/shared/Kit/RateLimit")

return function(t: any)
	local function setup(capacity: number, refill: number)
		local now = 0
		local limiter = RateLimit.new(capacity, refill, function()
			return now
		end)
		return limiter, function(dt: number)
			now += dt
		end
	end

	t.describe("RateLimit", function()
		t.it("allows capacity checks then rejects", function()
			local limiter = setup(2, 1)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(false)
		end)

		t.it("refills over time", function()
			local limiter, advance = setup(2, 1)
			limiter:check("a")
			limiter:check("a")
			advance(1)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(false)
		end)

		t.it("caps refill at capacity", function()
			local limiter, advance = setup(2, 1)
			limiter:check("a")
			limiter:check("a")
			advance(10)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(false)
		end)

		t.it("isolates keys", function()
			local limiter = setup(1, 0)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(false)
			t.expect(limiter:check("b")).toBe(true)
		end)

		t.it("never refills with zero rate", function()
			local limiter, advance = setup(1, 0)
			limiter:check("a")
			advance(1000)
			t.expect(limiter:check("a")).toBe(false)
		end)

		t.it("removes a key bucket on cleanup", function()
			local limiter = setup(1, 0)
			t.expect(limiter:check("a")).toBe(true)
			t.expect(limiter:check("a")).toBe(false)
			limiter:remove("a")
			t.expect(limiter:check("a")).toBe(true)
		end)

		t.it("rejects invalid configuration", function()
			t.expect(function()
				RateLimit.new(0, 1)
			end).toThrow()
			t.expect(function()
				RateLimit.new(math.huge, 1)
			end).toThrow()
			t.expect(function()
				RateLimit.new(1, -1)
			end).toThrow()
			t.expect(function()
				RateLimit.new(1, 0 / 0)
			end).toThrow()
		end)
	end)
end
