--!strict
-- Pure idempotency helpers over a receipt map ({ [key]: true | timestamp }).

export type Ledger = { [string]: boolean | number }

local function isValidKey(key: any): boolean
	return type(key) == "string" and key ~= ""
end

local function isFiniteNonNegative(value: any): boolean
	return type(value) == "number" and value == value and value >= 0 and value ~= math.huge
end

local function shouldProcess(receipts: Ledger, key: string): boolean
	if not isValidKey(key) then
		return false
	end
	return receipts[key] == nil or receipts[key] == false
end

local function markProcessed(receipts: Ledger, key: string): boolean
	if not isValidKey(key) then
		return false
	end
	if receipts[key] == nil or receipts[key] == false then
		receipts[key] = true
	end
	return true
end

local function record(receipts: { [string]: number }, key: string, timestamp: number?): boolean
	if not isValidKey(key) then
		return false
	end
	local grantedAt = if timestamp == nil then 0 else timestamp
	if not isFiniteNonNegative(grantedAt) then
		return false
	end
	if receipts[key] == nil then
		receipts[key] = grantedAt
	end
	return true
end

-- Removes the oldest timestamped receipts so at most `maxCount` entries remain.
local function prune(receipts: { [string]: number }, maxCount: number): number
	assert(
		isFiniteNonNegative(maxCount) and maxCount == math.floor(maxCount),
		"ReceiptLedger.prune: maxCount must be a non-negative integer"
	)
	local ids: { string } = {}
	for key in receipts do
		table.insert(ids, key)
	end
	local excess = #ids - maxCount
	if excess <= 0 then
		return 0
	end
	table.sort(ids, function(a, b)
		local ta = if type(receipts[a]) == "number" then receipts[a] else 0
		local tb = if type(receipts[b]) == "number" then receipts[b] else 0
		if ta == tb then
			return a < b
		end
		return ta < tb
	end)
	for i = 1, excess do
		receipts[ids[i]] = nil
	end
	return excess
end

return table.freeze({
	shouldProcess = shouldProcess,
	markProcessed = markProcessed,
	record = record,
	prune = prune,
})
