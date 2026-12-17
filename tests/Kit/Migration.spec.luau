--!strict
local Migration = require("../../src/shared/Kit/Migration")

return function(t: any)
	t.describe("Migration.run", function()
		t.it("is a no-op when versions match", function()
			local data: any = { SchemaVersion = 2 }
			t.expect(Migration.run(data, 2, {})).toBe(true)
			t.expect(data.SchemaVersion).toBe(2)
		end)

		t.it("applies migrations in order and updates SchemaVersion", function()
			local data: any = { SchemaVersion = 0, log = {} }
			local function step(n: number)
				return function(d: any)
					table.insert(d.log, n)
				end
			end
			t.expect(Migration.run(data, 3, { [1] = step(1), [2] = step(2), [3] = step(3) })).toBe(true)
			t.expect(data.log).toEqual({ 1, 2, 3 })
			t.expect(data.SchemaVersion).toBe(3)
		end)

		t.it("only runs migrations above the current version", function()
			local data: any = { SchemaVersion = 2, ran = 0 }
			local function count(d: any)
				d.ran += 1
			end
			t.expect(Migration.run(data, 3, { [1] = count, [2] = count, [3] = count })).toBe(true)
			t.expect(data.ran).toBe(1)
		end)

		t.it("fails on a missing migration and keeps the last good version", function()
			local data: any = { SchemaVersion = 0 }
			t.expect(Migration.run(data, 3, { [1] = function() end, [3] = function() end })).toBe(false)
			t.expect(data.SchemaVersion).toBe(1)
		end)

		t.it("fails on a throwing migration and keeps the last good version", function()
			local data: any = { SchemaVersion = 0 }
			local migrations = {
				[1] = function() end,
				[2] = function()
					error("boom")
				end,
			}
			t.expect(Migration.run(data, 2, migrations)).toBe(false)
			t.expect(data.SchemaVersion).toBe(1)
		end)

		t.it("rolls back a step that mutates then throws", function()
			local data: any = { SchemaVersion = 0, items = { 1 } }
			local migrations = {
				[1] = function(d: any)
					d.gold = 5
				end,
				[2] = function(d: any)
					d.items[2] = 2
					d.gold = nil
					d.extra = true
					error("boom")
				end,
			}
			t.expect(Migration.run(data, 2, migrations)).toBe(false)
			t.expect(data).toEqual({ SchemaVersion = 1, items = { 1 }, gold = 5 })
		end)

		t.it("rejects a NaN version", function()
			local data: any = { SchemaVersion = 0 / 0 }
			t.expect(Migration.run(data, 2, {})).toBe(false)
			t.expect(Migration.run({ SchemaVersion = 1 }, 0 / 0, {})).toBe(false)
		end)

		t.it("rejects invalid versions without touching data", function()
			for _, bad in { -1, 1.5, math.huge, "2" } do
				local data: any = { SchemaVersion = 1 }
				t.expect(Migration.run(data, bad :: any, {})).toBe(false)
				t.expect(data.SchemaVersion).toBe(1)
				local data2: any = { SchemaVersion = bad }
				t.expect(Migration.run(data2, 2, {})).toBe(false)
				t.expect(data2.SchemaVersion).toBe(bad)
			end
			local missing: any = {}
			t.expect(Migration.run(missing, 1, {})).toBe(false)
		end)

		t.it("fails when saved data is newer than the target", function()
			local data: any = { SchemaVersion = 5 }
			t.expect(Migration.run(data, 3, {})).toBe(false)
			t.expect(data.SchemaVersion).toBe(5)
		end)
	end)

	t.describe("Migration.upgradeProfile", function()
		-- ProfileStore's Reconcile: fill string keys the save lacks from the template, never overwrite.
		local function fakeProfile(data: any, template: any): any
			return {
				Data = data,
				reconciled = 0,
				Reconcile = function(self: any)
					self.reconciled += 1
					for key, value in template do
						if type(key) == "string" and self.Data[key] == nil then
							self.Data[key] = value
						end
					end
				end,
			}
		end

		t.it("migrates before Reconcile so a rename keeps the old value", function()
			local profile = fakeProfile({ SchemaVersion = 1, Gold = 7 }, { SchemaVersion = 2, Coins = 0, Gems = 0 })
			local migrations = {
				[2] = function(d: any)
					if d.Coins == nil then
						d.Coins = d.Gold
						d.Gold = nil
					end
				end,
			}
			t.expect(Migration.upgradeProfile(profile, 2, migrations)).toBe(true)
			t.expect(profile.Data).toEqual({ SchemaVersion = 2, Coins = 7, Gems = 0 })
			t.expect(profile.reconciled).toBe(1)
		end)

		t.it("skips Reconcile when a migration fails", function()
			local profile = fakeProfile({ SchemaVersion = 1, Gold = 7 }, { SchemaVersion = 2, Coins = 0 })
			t.expect(Migration.upgradeProfile(profile, 2, {})).toBe(false)
			t.expect(profile.Data).toEqual({ SchemaVersion = 1, Gold = 7 })
			t.expect(profile.reconciled).toBe(0)
		end)
	end)
end
