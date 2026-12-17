--!strict
-- Studio-only door into the running game for scripted tests (testing-run "Dev hooks").
-- Agents call it from the robloxstudio MCP, which shares the game's require cache:
--   eval_server_runtime: local H = require(game.ServerScriptService.Server.DevHooks); return H.getState()
--
-- Systems register what they can do:   DevHooks.register("skipTo", function(phase) ... end)
-- and what state they expose:           DevHooks.provideState("round", function() return {...} end)
-- and mark onboarding funnel steps:     DevHooks.markFunnel(player, "firstReward")
-- Conventional hook names: skipTo(phase), setClock(t), hold(flag), spawnBots(n).
-- Registration is free on live servers; calling hooks there errors.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Clock = require(ReplicatedStorage.Shared.Kit.Clock)

local ENABLED = RunService:IsStudio()

local hooks: { [string]: (...any) -> ...any } = {}
local stateProviders: { [string]: () -> any } = {}
local funnel: { [number]: { [string]: number } } = {}

local DevHooks = {}

function DevHooks.register(name: string, fn: (...any) -> ...any)
	assert(hooks[name] == nil, `DevHooks: hook "{name}" already registered`)
	hooks[name] = fn
end

function DevHooks.provideState(key: string, fn: () -> any)
	assert(stateProviders[key] == nil, `DevHooks: state "{key}" already provided`)
	stateProviders[key] = fn
end

function DevHooks.call(name: string, ...: any): ...any
	assert(ENABLED, "DevHooks only run in Studio")
	local fn = hooks[name]
	assert(fn, `DevHooks: no hook "{name}"; registered: {table.concat(DevHooks.list(), ", ")}`)
	return fn(...)
end

function DevHooks.list(): { string }
	local names = {}
	for name in hooks do
		table.insert(names, name)
	end
	table.sort(names)
	return names
end

-- Records the first time (server os.clock) each player reaches an onboarding step.
function DevHooks.markFunnel(player: Player, step: string)
	local steps = funnel[player.UserId]
	if steps == nil then
		steps = {}
		funnel[player.UserId] = steps
	end
	if steps[step] == nil then
		steps[step] = Clock.now()
	end
end

function DevHooks.getFunnel(player: Player): { [string]: number }
	return table.clone(funnel[player.UserId] or {})
end

-- A plain-table snapshot: players, their funnel times, and every provided state.
function DevHooks.getState(): { [string]: any }
	assert(ENABLED, "DevHooks only run in Studio")
	local players = {}
	for _, player in Players:GetPlayers() do
		players[player.Name] = { userId = player.UserId, funnel = DevHooks.getFunnel(player) }
	end
	local state: { [string]: any } = { clock = Clock.now(), players = players, hooks = DevHooks.list() }
	for key, provider in stateProviders do
		state[key] = provider()
	end
	return state
end

Players.PlayerAdded:Connect(function(player)
	DevHooks.markFunnel(player, "joined")
end)

Players.PlayerRemoving:Connect(function(player)
	funnel[player.UserId] = nil
end)

DevHooks.register("setClock", function(t: any)
	return Clock.freeze(t)
end)

DevHooks.register("advanceClock", function(dt: any)
	return Clock.advance(dt)
end)

DevHooks.register("resetClock", function()
	Clock.reset()
	return Clock.now()
end)

return DevHooks
