--!strict
-- Round phase machine: lobby -> intermission -> active -> results, driven by durations in seconds.
-- Pure: no Roblox globals. Call update() each tick; zero-duration phases are skipped, results is terminal.

local RoundState = {}

export type Phase = "lobby" | "intermission" | "active" | "results"
export type Durations = { lobby: number, intermission: number, active: number, results: number }
export type Machine = {
	get: () -> Phase,
	update: () -> Phase,
	setPhase: (phase: string) -> boolean,
	remaining: () -> number,
	skip: () -> Phase,
}

local ORDER: { Phase } = { "lobby", "intermission", "active", "results" }
local INDEX: { [string]: number } = {}
for i, phase in ORDER do
	INDEX[phase] = i
end
local LAST = #ORDER

function RoundState.new(durations: Durations, clock: (() -> number)?): Machine
	local now = clock or os.clock
	local lengths: { number } = {}
	for i, phase in ORDER do
		local seconds = (durations :: any)[phase]
		assert(
			type(seconds) == "number" and seconds >= 0 and seconds < math.huge,
			`RoundState: duration for {phase} must be a non-negative finite number`
		)
		lengths[i] = seconds
	end

	local index = 1
	local phaseStart = now()

	local function update(): Phase
		local t = now()
		while index < LAST and t - phaseStart >= lengths[index] do
			phaseStart += lengths[index]
			index += 1
		end
		return ORDER[index]
	end

	local machine: Machine = {
		get = function()
			return ORDER[index]
		end,
		update = update,
		setPhase = function(phase)
			local target = INDEX[phase]
			if not target then
				return false
			end
			index = target
			phaseStart = now()
			return true
		end,
		remaining = function()
			if index >= LAST then
				return 0
			end
			return math.max(0, lengths[index] - (now() - phaseStart))
		end,
		skip = function()
			if index < LAST then
				index += 1
				phaseStart = now()
			end
			return update()
		end,
	}
	return machine
end

return table.freeze(RoundState)
