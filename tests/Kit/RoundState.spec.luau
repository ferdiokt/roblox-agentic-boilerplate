--!strict
local RoundState = require("../../src/shared/Kit/RoundState")

local function newMachine(durations: any)
	local now = 0
	local machine = RoundState.new(durations, function()
		return now
	end)
	return machine, function(to: number)
		now = to
	end
end

return function(t: any)
	t.describe("RoundState", function()
		local durations = { lobby = 10, intermission = 5, active = 60, results = 8 }

		t.it("starts in lobby and advances as time passes", function()
			local machine, setNow = newMachine(durations)
			t.expect(machine.get()).toBe("lobby")
			setNow(9)
			t.expect(machine.update()).toBe("lobby")
			setNow(10)
			t.expect(machine.update()).toBe("intermission")
			setNow(15)
			t.expect(machine.update()).toBe("active")
			setNow(75)
			t.expect(machine.update()).toBe("results")
		end)

		t.it("can cross several phases in one update", function()
			local machine, setNow = newMachine(durations)
			setNow(1000)
			t.expect(machine.update()).toBe("results")
		end)

		t.it("skips zero-duration phases", function()
			local machine, setNow = newMachine({ lobby = 0, intermission = 0, active = 30, results = 5 })
			t.expect(machine.update()).toBe("active")
			setNow(30)
			t.expect(machine.update()).toBe("results")
		end)

		t.it("stops at results and never wraps", function()
			local machine, setNow = newMachine(durations)
			setNow(10000)
			t.expect(machine.update()).toBe("results")
			setNow(20000)
			t.expect(machine.update()).toBe("results")
			t.expect(machine.remaining()).toBe(0)
		end)

		t.it("setPhase accepts valid names and resets the phase clock", function()
			local machine, setNow = newMachine(durations)
			setNow(100)
			t.expect(machine.setPhase("active")).toBe(true)
			t.expect(machine.get()).toBe("active")
			setNow(159)
			t.expect(machine.update()).toBe("active")
			setNow(160)
			t.expect(machine.update()).toBe("results")
			t.expect(machine.setPhase("nope")).toBe(false)
			t.expect(machine.get()).toBe("results")
		end)

		t.it("reports remaining seconds", function()
			local machine, setNow = newMachine(durations)
			t.expect(machine.remaining()).toBe(10)
			setNow(4)
			t.expect(machine.remaining()).toBe(6)
			setNow(12)
			machine.update()
			t.expect(machine.remaining()).toBe(3)
		end)

		t.it("skip jumps to the next phase and stays at results", function()
			local machine, setNow = newMachine(durations)
			setNow(2)
			t.expect(machine.skip()).toBe("intermission")
			t.expect(machine.remaining()).toBe(5)
			machine.skip()
			t.expect(machine.skip()).toBe("results")
			t.expect(machine.skip()).toBe("results")
		end)

		t.it("skip into a zero-duration phase continues to the next phase", function()
			local machine = newMachine({ lobby = 5, intermission = 0, active = 30, results = 5 })
			t.expect(machine.skip()).toBe("active")
			t.expect(machine.remaining()).toBe(30)
		end)

		t.it("rejects invalid durations", function()
			for _, bad in { -1, 0 / 0, math.huge, "5" } do
				t.expect(function()
					RoundState.new({ lobby = bad, intermission = 1, active = 1, results = 1 } :: any)
				end).toThrow()
			end
			t.expect(function()
				RoundState.new({ lobby = 1, intermission = 1, active = 1 } :: any)
			end).toThrow()
		end)
	end)
end
