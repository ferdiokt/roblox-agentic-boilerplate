--!strict
local Ledger = require("../../src/shared/Kit/Ledger")

return function(t: any)
	t.describe("Ledger.grant", function()
		t.it("adds a positive integer amount", function()
			t.expect(Ledger.grant(0, 5)).toBe(5)
			t.expect(Ledger.grant(10, 1)).toBe(11)
		end)
		t.it("allows reaching exactly MAX_BALANCE", function()
			t.expect(Ledger.grant(Ledger.MAX_BALANCE - 1, 1)).toBe(Ledger.MAX_BALANCE)
		end)
		t.it("rejects overflow", function()
			t.expect(Ledger.grant(Ledger.MAX_BALANCE, 1)).toBe(nil)
			t.expect(Ledger.grant(1, Ledger.MAX_BALANCE)).toBe(nil)
		end)
		t.it("rejects invalid amounts", function()
			for _, amount in { 0, -1, 1.5, 0 / 0, math.huge, -math.huge } do
				t.expect(Ledger.grant(10, amount)).toBe(nil)
			end
		end)
		t.it("rejects invalid balances", function()
			for _, balance in { -1, 1.5, 0 / 0, math.huge } do
				t.expect(Ledger.grant(balance, 1)).toBe(nil)
			end
			-- a balance above MAX_BALANCE is invalid input, not just an overflow
			t.expect(Ledger.grant(Ledger.MAX_BALANCE + 2, 1)).toBe(nil)
			t.expect(Ledger.spend(Ledger.MAX_BALANCE + 2, 1)).toBe(nil)
		end)
	end)
	t.describe("Ledger.spend", function()
		t.it("subtracts a positive integer amount", function()
			t.expect(Ledger.spend(10, 4)).toBe(6)
			t.expect(Ledger.spend(10, 10)).toBe(0)
		end)
		t.it("returns nil past the balance", function()
			t.expect(Ledger.spend(10, 11)).toBe(nil)
			t.expect(Ledger.spend(0, 1)).toBe(nil)
		end)
		t.it("rejects invalid inputs", function()
			for _, amount in { 0, -1, 1.5, 0 / 0, math.huge, -math.huge } do
				t.expect(Ledger.spend(10, amount)).toBe(nil)
			end
			for _, balance in { -1, 1.5, 0 / 0, math.huge } do
				t.expect(Ledger.spend(balance, 1)).toBe(nil)
			end
		end)
	end)
	t.it("is frozen", function()
		t.expect(table.isfrozen(Ledger)).toBe(true)
	end)
end
