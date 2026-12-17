--!strict
-- Deterministic seeded PRNG (xorshift32 via bit32). Pure Luau (no Roblox globals, runnable in Lune).

export type WeightedEntry<T> = {
	item: T,
	weight: number,
}

export type Generator = {
	nextNumber: (self: Generator) -> number,
	nextInt: (self: Generator, min: number, max: number) -> number,
	pick: <T>(self: Generator, list: { T }) -> T,
	weightedPick: <T>(self: Generator, entries: { WeightedEntry<T> }) -> T,
	shuffle: <T>(self: Generator, list: { T }) -> { T },
	_state: number,
}

local function isFinite(n: any): boolean
	return type(n) == "number" and n == n and n ~= math.huge and n ~= -math.huge
end

local function nextU32(state: number): number
	local x = state
	x = bit32.bxor(x, bit32.lshift(x, 13))
	x = bit32.bxor(x, bit32.rshift(x, 17))
	x = bit32.bxor(x, bit32.lshift(x, 5))
	return x
end

local Gen = {}
Gen.__index = Gen

function Gen.nextNumber(self: Generator): number
	local s = nextU32(self._state)
	self._state = s
	return s / 4294967296
end

function Gen.nextInt(self: Generator, min: number, max: number): number
	assert(
		isFinite(min) and isFinite(max) and min == math.floor(min) and max == math.floor(max) and min <= max,
		"Rng.nextInt: min and max must be finite integers with min <= max"
	)
	local span = max - min + 1
	local value = min + math.floor(self:nextNumber() * span)
	return if value > max then max else value
end

function Gen.pick<T>(self: Generator, list: { T }): T
	local count = #list
	assert(count >= 1, "Rng.pick: list must not be empty")
	return list[self:nextInt(1, count)]
end

function Gen.weightedPick<T>(self: Generator, entries: { WeightedEntry<T> }): T
	assert(#entries >= 1, "Rng.weightedPick: entries must not be empty")
	local total = 0
	for _, entry in entries do
		local w = entry.weight
		assert(isFinite(w) and w >= 0, "Rng.weightedPick: weights must be finite and >= 0")
		total += w
	end
	assert(total > 0, "Rng.weightedPick: total weight must be > 0")

	local target = self:nextNumber() * total
	local running = 0
	local lastPositive: T? = nil
	for _, entry in entries do
		if entry.weight > 0 then
			lastPositive = entry.item
			running += entry.weight
			if target < running then
				return entry.item
			end
		end
	end
	return lastPositive :: T
end

function Gen.shuffle<T>(self: Generator, list: { T }): { T }
	local copy = table.clone(list)
	for i = #copy, 2, -1 do
		local j = self:nextInt(1, i)
		copy[i], copy[j] = copy[j], copy[i]
	end
	return copy
end

local Rng = {}

function Rng.new(seed: number): Generator
	assert(isFinite(seed), "Rng.new: seed must be a finite number")
	local initial = bit32.band(math.floor(seed), 0xFFFFFFFF)
	if initial == 0 then
		initial = 0x6D2B79F5
	end
	return setmetatable({ _state = initial }, Gen) :: any
end

return table.freeze(Rng)
