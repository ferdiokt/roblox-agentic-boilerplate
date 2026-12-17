--!strict
-- Pure bounded retry loader for player data sessions (no Roblox globals, runnable in Lune).

export type Options<T> = {
	maxAttempts: number,
	baseDelay: number,
	isConnected: () -> boolean,
	startSession: () -> T?,
	wait: (seconds: number) -> (),
}

local SessionLoader = {}

local function isFinite(n: any): boolean
	return type(n) == "number" and n == n and n ~= math.huge and n ~= -math.huge
end

function SessionLoader.load<T>(options: Options<T>): (T?, number)
	local maxAttempts = options.maxAttempts
	local baseDelay = options.baseDelay
	assert(
		isFinite(maxAttempts) and maxAttempts >= 1 and maxAttempts == math.floor(maxAttempts),
		"SessionLoader.load: maxAttempts must be an integer >= 1"
	)
	assert(isFinite(baseDelay) and baseDelay >= 0, "SessionLoader.load: baseDelay must be finite and >= 0")

	local attempts = 0
	for attempt = 1, maxAttempts do
		if not options.isConnected() then
			return nil, attempts
		end
		attempts = attempt
		local profile = options.startSession()
		if profile ~= nil or not options.isConnected() then
			return profile, attempts
		end
		if attempt < maxAttempts then
			options.wait(baseDelay * attempt)
			if not options.isConnected() then
				return nil, attempts
			end
		end
	end
	return nil, attempts
end

return table.freeze(SessionLoader)
