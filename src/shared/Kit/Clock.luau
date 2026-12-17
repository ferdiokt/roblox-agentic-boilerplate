--!strict
-- Injectable monotonic clock source. Live mode reads os.clock(); tests freeze/advance time deterministically.
-- Pure Luau (no Roblox globals).

export type ClockFn = () -> number

local frozenAt: number? = nil

local function isFinite(n: any): boolean
	return type(n) == "number" and n == n and n ~= math.huge and n ~= -math.huge
end

local Clock = {}

function Clock.now(): number
	if frozenAt ~= nil then
		return frozenAt
	end
	return os.clock()
end

function Clock.freeze(t: number?): number
	local target: number = if t ~= nil then t else os.clock()
	assert(isFinite(target), "Clock.freeze: time must be finite")
	frozenAt = target
	return target
end

function Clock.advance(dt: number): number
	assert(isFinite(dt) and dt >= 0, "Clock.advance: dt must be a finite number >= 0")
	local base: number = if frozenAt ~= nil then frozenAt else os.clock()
	local nextTime = base + dt
	frozenAt = nextTime
	return nextTime
end

function Clock.reset()
	frozenAt = nil
end

function Clock.isFrozen(): boolean
	return frozenAt ~= nil
end

return table.freeze(Clock)
