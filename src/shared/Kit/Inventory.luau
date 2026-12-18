--!strict
-- Pure item-count helpers over a plain { [id]: count } table. Mutations are all-or-nothing.

local MAX_COUNT = 2 ^ 53 - 1 -- largest count where integer + integer stays exact

local function isCount(value: any): boolean
	return type(value) == "number" and value == value and value ~= math.huge and value > 0 and value % 1 == 0
end

local function isStoredCount(value: any): boolean
	if value == nil then
		return true
	end
	return type(value) == "number"
		and value == value
		and value ~= math.huge
		and value >= 0
		and value <= MAX_COUNT
		and value % 1 == 0
end

local function isId(value: any): boolean
	return type(value) == "string" and value ~= ""
end

local function count(items: { [string]: number }, id: string): number
	return items[id] or 0
end

local function add(items: { [string]: number }, id: string, amount: number, maxStack: number?): boolean
	if not isId(id) or not isCount(amount) then
		return false
	end
	if maxStack ~= nil and not isCount(maxStack) then
		return false
	end
	local rawHave: any = items[id]
	if not isStoredCount(rawHave) then
		return false
	end
	local have: number = rawHave or 0
	-- compare without adding: a rounded sum could slip past the cap
	if amount > math.min(maxStack or MAX_COUNT, MAX_COUNT) - have then
		return false
	end
	items[id] = have + amount
	return true
end

local function remove(items: { [string]: number }, id: string, amount: number): boolean
	if not isId(id) or not isCount(amount) then
		return false
	end
	local rawHave: any = items[id]
	if not isStoredCount(rawHave) then
		return false
	end
	local have: number = rawHave or 0
	if amount > have then
		return false
	end
	local left = have - amount
	if left == 0 then
		items[id] = nil
	else
		items[id] = left
	end
	return true
end

return table.freeze({
	count = count,
	add = add,
	remove = remove,
})
