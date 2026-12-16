--!strict
-- Pure currency math: no side effects, no Roblox globals. Callers store the returned balance.

local MAX_BALANCE = 1e15

local function isInteger(value: any): boolean
	return type(value) == "number" and value == value and value ~= math.huge and value ~= -math.huge and value % 1 == 0
end

local function isBalance(value: any): boolean
	return isInteger(value) and value >= 0 and value <= MAX_BALANCE
end

local function isAmount(value: any): boolean
	return isInteger(value) and value > 0
end

local function grant(balance: number, amount: number): number?
	if not isBalance(balance) or not isAmount(amount) then
		return nil
	end
	local total = balance + amount
	if total > MAX_BALANCE then
		return nil
	end
	return total
end

local function spend(balance: number, amount: number): number?
	if not isBalance(balance) or not isAmount(amount) or amount > balance then
		return nil
	end
	return balance - amount
end

return table.freeze({
	MAX_BALANCE = MAX_BALANCE,
	grant = grant,
	spend = spend,
})
