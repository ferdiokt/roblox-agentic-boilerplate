--!strict
-- Tiny describe/it/expect for `lune run test`. Specs get the helpers as an argument (see tests/*.spec.luau).

export type Expect = {
	toBe: (expected: any) -> (),
	toEqual: (expected: any) -> (),
	toThrow: () -> (),
}

export type Spec = {
	describe: (name: string, body: () -> ()) -> (),
	it: (name: string, body: () -> ()) -> (),
	expect: (actual: any) -> Expect,
}

local function deepEqual(a: any, b: any): boolean
	if type(a) ~= "table" or type(b) ~= "table" then
		return a == b
	end
	for key, value in a do
		if not deepEqual(value, b[key]) then
			return false
		end
	end
	for key in b do
		if a[key] == nil then
			return false
		end
	end
	return true
end

local function show(value: any): string
	if type(value) == "string" then
		return string.format("%q", value)
	end
	return tostring(value)
end

local Harness = {}

-- Runs one spec file's registration function; returns the number of tests run and the failure messages.
function Harness.run(file: string, register: (spec: Spec) -> ()): (number, { string })
	local prefix: { string } = {}
	local ran, failures = 0, {}

	local spec: Spec = {
		describe = function(name, body)
			table.insert(prefix, name)
			body()
			table.remove(prefix)
		end,
		it = function(name, body)
			local label = `{file} > {table.concat(prefix, " > ")}{if #prefix > 0 then " > " else ""}{name}`
			ran += 1
			local ok, err = pcall(body)
			print(`{if ok then "PASS" else "FAIL"}  {label}`)
			if not ok then
				table.insert(failures, `{label}\n    {err}`)
			end
		end,
		expect = function(actual)
			return {
				toBe = function(expected)
					assert(actual == expected, `expected {show(expected)}, got {show(actual)}`)
				end,
				toEqual = function(expected)
					assert(deepEqual(actual, expected), "tables differ (deep compare)")
				end,
				toThrow = function()
					assert(not pcall(actual), "expected the function to throw")
				end,
			}
		end,
	}

	register(spec)
	return ran, failures
end

return Harness
