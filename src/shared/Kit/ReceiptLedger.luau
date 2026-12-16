--!strict
-- Pure idempotency helpers over a { [key]: true } table (e.g. purchase receipt ids).

local function shouldProcess(receipts: { [string]: boolean }, key: string): boolean
	if type(key) ~= "string" or key == "" then
		return false
	end
	return receipts[key] ~= true
end

local function markProcessed(receipts: { [string]: boolean }, key: string): boolean
	if type(key) ~= "string" or key == "" then
		return false
	end
	receipts[key] = true
	return true
end

return table.freeze({
	shouldProcess = shouldProcess,
	markProcessed = markProcessed,
})
