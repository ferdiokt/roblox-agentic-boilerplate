--!strict
-- Pure item-count helpers over a plain { [id]: count } table. Mutations are all-or-nothing.

local MAX_COUNT = 2 ^ 53

local function isCount(value: any): boolean
	return type(value) == "number" and value == value and value ~= math.huge and value > 0 and value % 1 == 0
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
	local total = (items[id] or 0) + amount
	if total > (maxStack or MAX_COUNT) then
		return false
	end
	items[id] = total
	return true
end

local function remove(items: { [string]: number }, id: string, amount: number): boolean
	if not isId(id) or not isCount(amount) then
		return false
	end
	local have = items[id] or 0
	if amount > have then
		return false
	end
	local left = have - amount
	items[id] = if left == 0 then nil else left
	return true
end

return table.freeze({
	count = count,
	add = add,
	remove = remove,
})
