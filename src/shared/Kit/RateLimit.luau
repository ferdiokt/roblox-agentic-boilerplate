--!strict
-- Token-bucket rate limiter, one bucket per key. Pure Luau (no Roblox globals).

type Bucket = { tokens: number, last: number }

export type Limiter = {
	check: (self: Limiter, key: any) -> boolean,
	remove: (self: Limiter, key: any) -> (),
	_capacity: number,
	_refill: number,
	_clock: () -> number,
	_buckets: { [any]: Bucket },
}

local Limiter = {}
Limiter.__index = Limiter

local function isFinite(n: number): boolean
	return n == n and n ~= math.huge and n ~= -math.huge
end

function Limiter.check(self: Limiter, key: any): boolean
	local now = self._clock()
	local bucket = self._buckets[key]
	if bucket == nil then
		bucket = { tokens = self._capacity, last = now }
		self._buckets[key] = bucket
	else
		local elapsed = math.max(0, now - bucket.last)
		bucket.tokens = math.min(self._capacity, bucket.tokens + elapsed * self._refill)
		bucket.last = now
	end
	if bucket.tokens >= 1 then
		bucket.tokens -= 1
		return true
	end
	return false
end

function Limiter.remove(self: Limiter, key: any)
	self._buckets[key] = nil
end

local RateLimit = {}

function RateLimit.new(capacity: number, refillPerSecond: number, clock: (() -> number)?): Limiter
	assert(type(capacity) == "number" and isFinite(capacity) and capacity > 0, "capacity must be finite and > 0")
	assert(
		type(refillPerSecond) == "number" and isFinite(refillPerSecond) and refillPerSecond >= 0,
		"refillPerSecond must be finite and >= 0"
	)
	local self = {
		_capacity = capacity,
		_refill = refillPerSecond,
		_clock = clock or os.clock,
		_buckets = {},
	}
	return setmetatable(self, Limiter) :: any
end

return table.freeze(RateLimit)
