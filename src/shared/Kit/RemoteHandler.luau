--!strict
-- Table-driven remote dispatcher: validate -> rate limit -> run, errors never leak to the client.
-- Pure Luau (no Roblox globals). Server wiring, one connection per remote declared in Remotes:
--
--   local handler = RemoteHandler.new()
--   handler:register("Buy", { validate = ..., rateLimit = RateLimit.new(5, 1), run = ... })
--   Remotes.Buy.OnServerEvent:Connect(function(player, ...)
--       handler:handle("Buy", player, ...)
--   end)
--
-- For RemoteFunction, use the returned `ok, valueOrError` as the OnServerInvoke result.

export type Options = {
	validate: ((player: any, ...any) -> (boolean, string?))?,
	run: (player: any, ...any) -> any,
	rateLimit: { check: (any, key: any) -> boolean }?,
	rateKey: ((player: any) -> any)?,
}

export type Handler = {
	register: (self: Handler, name: string, options: Options) -> (),
	handle: (self: Handler, name: string, player: any, ...any) -> (boolean, any),
	names: (self: Handler) -> { string },
	_entries: { [string]: Options },
}

local Handler = {}
Handler.__index = Handler

function Handler.register(self: Handler, name: string, options: Options)
	assert(type(name) == "string" and name ~= "", "remote name must be a non-empty string")
	assert(self._entries[name] == nil, `remote already registered: {name}`)
	assert(type(options.run) == "function", "run must be a function")
	self._entries[name] = options
end

function Handler.handle(self: Handler, name: string, player: any, ...: any): (boolean, any)
	local entry = self._entries[name]
	if entry == nil then
		return false, `unknown remote: {name}`
	end
	local validate = entry.validate
	if validate then
		-- A validator that throws on hostile input counts as a refusal; the error text stays on the server.
		local called, ok, reason = pcall(validate, player, ...)
		if not called then
			return false, "invalid arguments"
		end
		if not ok then
			return false, reason or "invalid arguments"
		end
	end
	local rateLimit = entry.rateLimit
	if rateLimit then
		local key: any = tostring(player)
		local rateKey = entry.rateKey
		if rateKey then
			local called, value = pcall(rateKey, player)
			if not called then
				return false, "internal error"
			end
			key = value
		end
		-- A nil or NaN key makes a table-backed limiter throw; treat it like any other handler fault.
		local called, allowed = pcall(rateLimit.check, rateLimit, key)
		if not called then
			return false, "internal error"
		end
		if not allowed then
			return false, "rate limited"
		end
	end
	local ok, result = pcall(entry.run, player, ...)
	if not ok then
		return false, "internal error"
	end
	return true, result
end

function Handler.names(self: Handler): { string }
	local names = {}
	for name in self._entries do
		table.insert(names, name)
	end
	table.sort(names)
	return names
end

local RemoteHandler = {}

function RemoteHandler.new(): Handler
	return setmetatable({ _entries = {} }, Handler) :: any
end

return table.freeze(RemoteHandler)
