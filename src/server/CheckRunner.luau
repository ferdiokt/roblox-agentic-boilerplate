--!strict
-- Pure batch assertion runner behind TestTools.runChecks. No Roblox globals (Lune-tested).
-- Runs every named check in order under pcall so one failure or error never aborts the rest.

export type CheckSpec = {
	name: string,
	fn: () -> (boolean, string?),
}

export type Failure = {
	name: string,
	detail: string,
}

export type RunResult = {
	ok: boolean,
	passed: number,
	failed: { Failure },
}

local CheckRunner = {}

function CheckRunner.run(checks: { CheckSpec }): RunResult
	local passed = 0
	local failed: { Failure } = {}
	for index, check in checks do
		local name = if type(check) == "table"
				and type(check.name) == "string"
				and check.name ~= ""
			then check.name
			else `check#{index}`
		if type(check) ~= "table" or type(check.fn) ~= "function" then
			table.insert(failed, { name = name, detail = "check must have a function field `fn`" })
			continue
		end
		local called, ok, detail = pcall(check.fn)
		if not called then
			table.insert(failed, { name = name, detail = tostring(ok) })
		elseif ok == true then
			passed += 1
		else
			local message = if detail ~= nil then tostring(detail) else "check returned false"
			table.insert(failed, { name = name, detail = message })
		end
	end
	return {
		ok = #failed == 0,
		passed = passed,
		failed = failed,
	}
end

return table.freeze(CheckRunner)
