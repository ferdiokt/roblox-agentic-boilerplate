--!strict
local Inventory = require("../../src/shared/Kit/Inventory")

return function(t: any)
	t.describe("Inventory", function()
		t.it("counts 0 for a missing id", function()
			t.expect(Inventory.count({}, "sword")).toBe(0)
		end)
		t.it("adds and counts", function()
			local items: { [string]: number } = {}
			t.expect(Inventory.add(items, "sword", 2)).toBe(true)
			t.expect(Inventory.add(items, "sword", 3)).toBe(true)
			t.expect(Inventory.count(items, "sword")).toBe(5)
		end)
		t.it("refuses past the stack cap and leaves the table unchanged", function()
			local items: { [string]: number } = { potion = 8 }
			t.expect(Inventory.add(items, "potion", 3, 10)).toBe(false)
			t.expect(Inventory.count(items, "potion")).toBe(8)
			t.expect(Inventory.add(items, "potion", 2, 10)).toBe(true)
			t.expect(Inventory.count(items, "potion")).toBe(10)
			t.expect(Inventory.add(items, "gem", 11, 10)).toBe(false)
			t.expect(items.gem).toBe(nil)
		end)
		t.it("refuses exact-integer overflow without change", function()
			local items: { [string]: number } = { big = 2 ^ 53 - 1 }
			t.expect(Inventory.add(items, "big", 1)).toBe(false)
			t.expect(items.big).toBe(2 ^ 53 - 1)
			local fresh: { [string]: number } = { a = 1 }
			t.expect(Inventory.add(fresh, "a", 2 ^ 53 - 1)).toBe(false)
			t.expect(Inventory.add(fresh, "a", 1, 1e300)).toBe(true)
			t.expect(fresh.a).toBe(2)
			t.expect(Inventory.add(fresh, "a", 2 ^ 53 - 2, 1e300)).toBe(false)
			t.expect(fresh.a).toBe(2)
		end)
		t.it("rejects invalid maxStack without change", function()
			local items: { [string]: number } = { a = 1 }
			for _, cap in { 0, -1, 1.5, 0 / 0, math.huge } do
				t.expect(Inventory.add(items, "a", 1, cap)).toBe(false)
				t.expect(Inventory.add(items, "new", 1, cap)).toBe(false)
			end
			t.expect(items.a).toBe(1)
			t.expect(items.new).toBe(nil)
		end)
		t.it("removes and deletes the key at 0", function()
			local items: { [string]: number } = { sword = 3 }
			t.expect(Inventory.remove(items, "sword", 1)).toBe(true)
			t.expect(Inventory.count(items, "sword")).toBe(2)
			t.expect(Inventory.remove(items, "sword", 2)).toBe(true)
			t.expect(items.sword).toBe(nil)
		end)
		t.it("refuses insufficient removal without change", function()
			local items: { [string]: number } = { sword = 1 }
			t.expect(Inventory.remove(items, "sword", 2)).toBe(false)
			t.expect(Inventory.remove(items, "axe", 1)).toBe(false)
			t.expect(Inventory.count(items, "sword")).toBe(1)
		end)
		t.it("rejects bad ids and counts without change", function()
			local items: { [string]: number } = { sword = 2 }
			for _, count in { 0, -1, 1.5, 0 / 0, math.huge } do
				t.expect(Inventory.add(items, "sword", count)).toBe(false)
				t.expect(Inventory.remove(items, "sword", count)).toBe(false)
			end
			t.expect(Inventory.add(items, "", 1)).toBe(false)
			t.expect(Inventory.remove(items, "", 1)).toBe(false)
			t.expect(Inventory.add(items, (nil :: any) :: string, 1)).toBe(false)
			t.expect(Inventory.count(items, "sword")).toBe(2)
			t.expect(items[""]).toBe(nil)
		end)
		t.it("rejects corrupt stored counts without mutating or throwing", function()
			for _, corrupt in { -3, 0 / 0, math.huge, 1.5, "bad" :: any } do
				local items: { [string]: any } = { sword = corrupt }
				t.expect(Inventory.add(items, "sword", 1)).toBe(false)
				t.expect(Inventory.remove(items, "sword", 1)).toBe(false)
				if corrupt == corrupt then
					t.expect(items.sword).toBe(corrupt)
				else
					t.expect(items.sword ~= items.sword).toBe(true)
				end
			end
		end)
		t.it("is frozen", function()
			t.expect(table.isfrozen(Inventory)).toBe(true)
		end)
	end)
end
