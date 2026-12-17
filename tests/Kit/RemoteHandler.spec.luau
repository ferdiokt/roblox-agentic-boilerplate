--!strict
local RateLimit = require("../../src/shared/Kit/RateLimit")
local RemoteHandler = require("../../src/shared/Kit/RemoteHandler")

return function(t: any)
	t.describe("RemoteHandler", function()
		t.it("returns true and the value on success", function()
			local h = RemoteHandler.new()
			h:register("Add", {
				run = function(_player: any, a: number, b: number)
					return a + b
				end,
			})
			local ok, value = h:handle("Add", "p1", 2, 3)
			t.expect(ok).toBe(true)
			t.expect(value).toBe(5)
		end)

		t.it("reports unknown remotes", function()
			local ok, err = RemoteHandler.new():handle("Nope", "p1")
			t.expect(ok).toBe(false)
			t.expect(err).toBe("unknown remote: Nope")
		end)

		t.it("uses the validator reason or a default", function()
			local h = RemoteHandler.new()
			local ran = false
			h:register("A", {
				validate = function()
					return false, "bad amount"
				end,
				run = function()
					ran = true
				end,
			})
			h:register("B", {
				validate = function()
					return false
				end,
				run = function()
					ran = true
				end,
			})
			local _, errA = h:handle("A", "p1")
			local okB, errB = h:handle("B", "p1")
			t.expect(errA).toBe("bad amount")
			t.expect(okB).toBe(false)
			t.expect(errB).toBe("invalid arguments")
			t.expect(ran).toBe(false)
		end)

		t.it("rate limits per player", function()
			local now = 0
			local h = RemoteHandler.new()
			h:register("Buy", {
				rateLimit = RateLimit.new(1, 0, function()
					return now
				end),
				run = function()
					return "ok"
				end,
			})
			t.expect((h:handle("Buy", "p1"))).toBe(true)
			local ok, err = h:handle("Buy", "p1")
			t.expect(ok).toBe(false)
			t.expect(err).toBe("rate limited")
			t.expect((h:handle("Buy", "p2"))).toBe(true)
		end)

		t.it("groups buckets by a custom rateKey", function()
			local h = RemoteHandler.new()
			h:register("Buy", {
				rateLimit = RateLimit.new(1, 0, function()
					return 0
				end),
				rateKey = function()
					return "shared"
				end,
				run = function()
					return true
				end,
			})
			t.expect((h:handle("Buy", "p1"))).toBe(true)
			local ok, err = h:handle("Buy", "p2")
			t.expect(ok).toBe(false)
			t.expect(err).toBe("rate limited")
		end)

		t.it("does not spend rate tokens on invalid arguments", function()
			local h = RemoteHandler.new()
			h:register("Buy", {
				rateLimit = RateLimit.new(1, 0, function()
					return 0
				end),
				validate = function(_player: any, ok: any)
					return ok == true, "no"
				end,
				run = function()
					return true
				end,
			})
			t.expect((h:handle("Buy", "p1", false))).toBe(false)
			t.expect((h:handle("Buy", "p1", true))).toBe(true)
		end)

		t.it("rejects duplicate or empty names", function()
			local h = RemoteHandler.new()
			h:register("A", {
				run = function() end,
			})
			t.expect(function()
				h:register("A", {
					run = function() end,
				})
			end).toThrow()
			t.expect(function()
				h:register("", {
					run = function() end,
				})
			end).toThrow()
		end)

		t.it("refuses when the validator throws, without running", function()
			local h = RemoteHandler.new()
			local ran = false
			h:register("Buy", {
				validate = function(_player: any, amount: any)
					return amount > 0
				end,
				run = function()
					ran = true
				end,
			})
			local ok, err = h:handle("Buy", "p1", "not a number")
			t.expect(ok).toBe(false)
			t.expect(err).toBe("invalid arguments")
			t.expect(ran).toBe(false)
		end)

		t.it("returns internal error when rateKey throws or gives an unusable key", function()
			local h = RemoteHandler.new()
			local ran = false
			local function run()
				ran = true
			end
			h:register("Throws", {
				rateLimit = RateLimit.new(5, 0),
				rateKey = function()
					error("secret detail")
				end,
				run = run,
			})
			h:register("NilKey", {
				rateLimit = RateLimit.new(5, 0),
				rateKey = function()
					return nil
				end,
				run = run,
			})
			for _, name in { "Throws", "NilKey" } do
				local ok, err = h:handle(name, "p1")
				t.expect(ok).toBe(false)
				t.expect(err).toBe("internal error")
			end
			t.expect(ran).toBe(false)
		end)

		t.it("catches run errors", function()
			local h = RemoteHandler.new()
			h:register("Boom", {
				run = function()
					error("secret detail")
				end,
			})
			local ok, err = h:handle("Boom", "p1")
			t.expect(ok).toBe(false)
			t.expect(err).toBe("internal error")
		end)

		t.it("lists sorted names", function()
			local h = RemoteHandler.new()
			for _, name in { "c", "a", "b" } do
				h:register(name, {
					run = function() end,
				})
			end
			t.expect(h:names()).toEqual({ "a", "b", "c" })
		end)
	end)
end
