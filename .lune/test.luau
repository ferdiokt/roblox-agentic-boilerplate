--!strict
-- `lune run test`: runs every tests/**/*.spec.luau. Exits 1 on any failure and when no test ran
-- (a green run that tested nothing is a bug). Pure Luau only; engine code needs a Studio playtest.

local fs = require("@lune/fs")
local process = require("@lune/process")

local Harness = require("./harness")

local function findSpecs(dir: string, found: { string })
	for _, entry in fs.readDir(dir) do
		local path = `{dir}/{entry}`
		if fs.isDir(path) then
			findSpecs(path, found)
		elseif string.match(entry, "%.spec%.luau$") then
			table.insert(found, path)
		end
	end
end

local specs: { string } = {}
findSpecs("tests", specs)
table.sort(specs)

local total, failures = 0, {}
for _, path in specs do
	-- require resolves relative to this file (.lune/), tests/ sits one level up
	local register = (require :: any)(`../{string.gsub(path, "%.luau$", "")}`)
	local ran, failed = Harness.run(path, register)
	total += ran
	table.move(failed, 1, #failed, #failures + 1, failures)
end

print(`\n{total} tests, {#failures} failed, {#specs} spec files`)
for _, message in failures do
	print(`\nFAILED {message}`)
end
if #failures > 0 or total == 0 then
	process.exit(1)
end
