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
	if entry.validate then
		local ok, reason = entry.validate(player, ...)
		if not ok then
			return false, reason or "invalid arguments"
		end
	end
	if entry.rateLimit then
		local key = if entry.rateKey then entry.rateKey(player) else tostring(player)
		if not entry.rateLimit:check(key) then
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
