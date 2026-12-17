--!strict
local SessionLoader = require("../src/server/SessionLoader")

return function(t: any)
	t.describe("SessionLoader", function()
		t.it("returns immediately on first-attempt success without waiting", function()
			local waits: { number } = {}
			local profile, attempts = SessionLoader.load({
				maxAttempts = 3,
				baseDelay = 1,
				isConnected = function()
					return true
				end,
				startSession = function()
					return { id = "ok" }
				end,
				wait = function(s)
					table.insert(waits, s)
				end,
			})
			t.expect(profile).toEqual({ id = "ok" })
			t.expect(attempts).toBe(1)
			t.expect(waits).toEqual({})
		end)

		t.it("retries with linear backoff and succeeds on later attempt", function()
			local waits: { number } = {}
			local calls = 0
			local profile, attempts = SessionLoader.load({
				maxAttempts = 3,
				baseDelay = 1,
				isConnected = function()
					return true
				end,
				startSession = function()
					calls += 1
					if calls < 3 then
						return nil
					end
					return { id = "recovered" }
				end,
				wait = function(s)
					table.insert(waits, s)
				end,
			})
			t.expect(profile).toEqual({ id = "recovered" })
			t.expect(attempts).toBe(3)
			t.expect(waits).toEqual({ 1, 2 })
		end)

		t.it("returns nil after exhaustion without waiting after the final attempt", function()
			local waits: { number } = {}
			local profile, attempts = SessionLoader.load({
				maxAttempts = 3,
				baseDelay = 1.5,
				isConnected = function()
					return true
				end,
				startSession = function()
					return nil
				end,
				wait = function(s)
					table.insert(waits, s)
				end,
			})
			t.expect(profile).toBe(nil)
			t.expect(attempts).toBe(3)
			t.expect(waits).toEqual({ 1.5, 3 })
		end)

		t.it("stops immediately if player disconnects before, during, or after wait", function()
			-- Disconnect before attempt 1
			local calls1 = 0
			local p1, a1 = SessionLoader.load({
				maxAttempts = 3,
				baseDelay = 1,
				isConnected = function()
					return false
				end,
				startSession = function()
					calls1 += 1
					return nil
				end,
				wait = function() end,
			})
			t.expect(p1).toBe(nil)
			t.expect(a1).toBe(0)
			t.expect(calls1).toBe(0)

			-- Disconnect during wait between attempt 1 and 2
			local connected = true
			local calls2 = 0
			local p2, a2 = SessionLoader.load({
				maxAttempts = 3,
				baseDelay = 1,
				isConnected = function()
					return connected
				end,
				startSession = function()
					calls2 += 1
					return nil
				end,
				wait = function()
					connected = false
				end,
			})
			t.expect(p2).toBe(nil)
			t.expect(a2).toBe(1)
			t.expect(calls2).toBe(1)

			-- Disconnect during startSession returns whatever profile came back so caller can EndSession
			local connected3 = true
			local p3, a3 = SessionLoader.load({
				maxAttempts = 3,
				baseDelay = 1,
				isConnected = function()
					return connected3
				end,
				startSession = function()
					connected3 = false
					return { id = "late" }
				end,
				wait = function() end,
			})
			t.expect(p3).toEqual({ id = "late" })
			t.expect(a3).toBe(1)
		end)

		t.it("validates maxAttempts and baseDelay", function()
			local badAttempts: { any } = { 0, -1, 1.5, math.huge, 0 / 0 }
			for _, bad in badAttempts do
				t.expect(function()
					SessionLoader.load({
						maxAttempts = bad,
						baseDelay = 1,
						isConnected = function()
							return true
						end,
						startSession = function()
							return nil
						end,
						wait = function() end,
					})
				end).toThrow()
			end
			t.expect(function()
				SessionLoader.load({
					maxAttempts = 1,
					baseDelay = -0.1,
					isConnected = function()
						return true
					end,
					startSession = function()
						return nil
					end,
					wait = function() end,
				})
			end).toThrow()
		end)
	end)
end
