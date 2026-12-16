--!strict
-- Argument validators for remote handlers. Pure Luau (no Roblox globals).

local Validate = {}

function Validate.string(value: any, minLen: number?, maxLen: number?): boolean
	if type(value) ~= "string" then
		return false
	end
	local len = #value
	if minLen ~= nil and len < minLen then
		return false
	end
	if maxLen ~= nil and len > maxLen then
		return false
	end
	return true
end

function Validate.number(value: any, min: number?, max: number?, integer: boolean?): boolean
	if type(value) ~= "number" or value ~= value or value == math.huge or value == -math.huge then
		return false
	end
	if min ~= nil and value < min then
		return false
	end
	if max ~= nil and value > max then
		return false
	end
	if integer == true and value ~= math.floor(value) then
		return false
	end
	return true
end

function Validate.member(value: any, allowed: { [any]: any }): boolean
	return allowed[value] == true
end

return table.freeze(Validate)
