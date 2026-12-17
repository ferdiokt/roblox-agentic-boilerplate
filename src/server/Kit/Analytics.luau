--!strict
-- Validating wrapper around AnalyticsService:LogCustomEvent. The service is injected so the module
-- stays testable in Lune; `fromGame` resolves the real one lazily (no Roblox globals at load time).
-- Custom fields: only the three `Enum.AnalyticsCustomFieldKeys` names feed the dashboards (roblox-analytics), so any
-- other key is refused instead of being dropped silently. Bucket values; never put ids or timestamps in a field.

export type Service = {
	LogCustomEvent: (self: any, player: any, eventName: string, value: number?, fields: { [string]: any }?) -> (),
}

export type Logger = {
	logCustomEvent: (
		self: Logger,
		player: any,
		eventName: string,
		value: number?,
		fields: { [string]: any }?
	) -> boolean,
	_service: Service,
}

local Logger = {}
Logger.__index = Logger

local FIELD_KEYS: { [string]: boolean } =
	table.freeze({ CustomField01 = true, CustomField02 = true, CustomField03 = true })

local function validFields(fields: any): boolean
	if fields == nil then
		return true
	end
	if type(fields) ~= "table" then
		return false
	end
	for key, value in fields do
		if type(key) ~= "string" or not FIELD_KEYS[key] then
			return false
		end
		local kind = type(value)
		if kind ~= "string" and kind ~= "number" and kind ~= "boolean" then
			return false
		end
	end
	return true
end

function Logger.logCustomEvent(
	self: Logger,
	player: any,
	eventName: string,
	value: number?,
	fields: { [string]: any }?
): boolean
	if type(eventName) ~= "string" or eventName == "" then
		return false
	end
	if value ~= nil and (type(value) ~= "number" or value ~= value or value == math.huge or value == -math.huge) then
		return false
	end
	if not validFields(fields) then
		return false
	end
	local ok = pcall(self._service.LogCustomEvent, self._service, player, eventName, value, fields)
	return ok
end

local Analytics = {}

function Analytics.new(service: Service): Logger
	return setmetatable({ _service = service }, Logger) :: any
end

function Analytics.fromGame(): Logger
	return Analytics.new((game :: any):GetService("AnalyticsService"))
end

return table.freeze(Analytics)
