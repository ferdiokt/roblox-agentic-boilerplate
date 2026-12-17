--!strict
local Rng = require("../../src/shared/Kit/Rng")

return function(t: any)
	t.describe("Rng", function()
		t.it("produces identical sequences for identical seeds and varies across seeds", function()
			local a = Rng.new(42)
			local b = Rng.new(42)
			local c = Rng.new(43)
			local seqA = {}
			local seqB = {}
			local seqC = {}
			for i = 1, 10 do
				seqA[i] = a:nextNumber()
				seqB[i] = b:nextNumber()
				seqC[i] = c:nextNumber()
				t.expect(seqA[i] >= 0 and seqA[i] < 1).toBe(true)
			end
			t.expect(seqA).toEqual(seqB)
			t.expect(seqA[1] ~= seqC[1] or seqA[2] ~= seqC[2]).toBe(true)

			-- Seed 0 and negative seeds are normalized safely
			local z1 = Rng.new(0):nextNumber()
			local z2 = Rng.new(0):nextNumber()
			t.expect(z1).toBe(z2)
			t.expect(z1 >= 0 and z1 < 1).toBe(true)
			local neg = Rng.new(-99):nextNumber()
			t.expect(neg >= 0 and neg < 1).toBe(true)
		end)

		t.it("nextInt stays within inclusive bounds and handles single-value ranges", function()
			local rng = Rng.new(7)
			for _ = 1, 50 do
				local v = rng:nextInt(-3, 4)
				t.expect(v >= -3 and v <= 4 and v == math.floor(v)).toBe(true)
			end
			t.expect(rng:nextInt(5, 5)).toBe(5)
		end)

		t.it("pick and shuffle are deterministic and shuffle does not mutate input", function()
			local items = { "a", "b", "c", "d", "e" }
			local s1 = Rng.new(123):shuffle(items)
			local s2 = Rng.new(123):shuffle(items)
			t.expect(s1).toEqual(s2)
			t.expect(items).toEqual({ "a", "b", "c", "d", "e" })

			local picked = Rng.new(123):pick(items)
			t.expect(picked).toBe(Rng.new(123):pick(items))
		end)

		t.it("weightedPick respects weights and skips zero-weight entries", function()
			local rng = Rng.new(999)
			local counts = { common = 0, rare = 0, zero = 0 }
			local entries = {
				{ item = "common", weight = 9 },
				{ item = "rare", weight = 1 },
				{ item = "zero", weight = 0 },
			}
			for _ = 1, 200 do
				local choice = rng:weightedPick(entries)
				counts[choice] += 1
			end
			t.expect(counts.zero).toBe(0)
			t.expect(counts.common > counts.rare).toBe(true)
			t.expect(counts.rare > 0).toBe(true)
		end)

		t.it("rejects invalid seeds, bounds, empty lists and invalid weights", function()
			t.expect(function()
				Rng.new(0 / 0)
			end).toThrow()
			t.expect(function()
				Rng.new(math.huge)
			end).toThrow()

			local rng = Rng.new(1)
			t.expect(function()
				rng:nextInt(5, 4)
			end).toThrow()
			t.expect(function()
				rng:nextInt(1.5, 3)
			end).toThrow()
			t.expect(function()
				rng:pick({})
			end).toThrow()
			t.expect(function()
				rng:weightedPick({})
			end).toThrow()
			t.expect(function()
				rng:weightedPick({ { item = "a", weight = 0 } })
			end).toThrow()
			t.expect(function()
				rng:weightedPick({ { item = "a", weight = -1 } })
			end).toThrow()
		end)
	end)
end
