--!strict
local Clock = require("../../src/shared/Kit/Clock")
local RateLimit = require("../../src/shared/Kit/RateLimit")
local RoundState = require("../../src/shared/Kit/RoundState")

return function(t: any)
	t.describe("Clock", function()
		t.it("reads os.clock when unfrozen and freezes/advances deterministically", function()
			Clock.reset()
			t.expect(Clock.isFrozen()).toBe(false)
			t.expect(type(Clock.now())).toBe("number")

			t.expect(Clock.freeze(100)).toBe(100)
			t.expect(Clock.isFrozen()).toBe(true)
			t.expect(Clock.now()).toBe(100)

			t.expect(Clock.advance(2.5)).toBe(102.5)
			t.expect(Clock.now()).toBe(102.5)
			t.expect(Clock.advance(0)).toBe(102.5)

			Clock.reset()
			t.expect(Clock.isFrozen()).toBe(false)
		end)

		t.it("rejects non-finite or negative arguments", function()
			Clock.reset()
			local badTimes: { any } = { 0 / 0, math.huge, -math.huge, "10" }
			for _, bad in badTimes do
				t.expect(function()
					Clock.freeze(bad)
				end).toThrow()
				t.expect(function()
					Clock.advance(bad)
				end).toThrow()
			end
			t.expect(function()
				Clock.advance(-0.1)
			end).toThrow()
		end)

		t.it("drives RateLimit and RoundState deterministically", function()
			Clock.freeze(10)
			local limiter = RateLimit.new(1, 0.5, Clock.now)
			local round = RoundState.new({ lobby = 5, intermission = 0, active = 10, results = 5 }, Clock.now)

			t.expect(limiter:check("p1")).toBe(true)
			t.expect(limiter:check("p1")).toBe(false)
			t.expect(round.get()).toBe("lobby")

			Clock.advance(5)
			t.expect(limiter:check("p1")).toBe(true)
			t.expect(round.update()).toBe("active")

			Clock.reset()
		end)
	end)
end
