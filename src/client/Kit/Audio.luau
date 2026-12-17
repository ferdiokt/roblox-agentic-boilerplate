--!strict
-- Small client audio bus: one master volume, sfx and music handles.
-- Uses the new Audio API (AudioPlayer -> AudioFader -> AudioDeviceOutput) and falls back to legacy
-- Sound + SoundGroup when AudioPlayer cannot be created. Services are fetched lazily so the module
-- loads anywhere. `AudioPlayer.Asset` verified against Roblox docs (AssetId is deprecated).
-- Each handle owns one voice (an AudioPlayer with its Wire, or a Sound) until `handle.destroy()` or `bus.destroy()`.
-- `play()` does nothing while the voice plays, so overlapping one-shots need a handle each: destroy it when done.

local CONSTANTS = {
	-- sound-roblox SR1: the bus graph is built on the client, once per player.
	-- sound-roblox section 1: new Audio API preferred, legacy Sound only as fallback.
	DEFAULT_MASTER = 1,
	-- Volumes are 0-1 for callers (AudioPlayer allows up to 10; we never boost).
	MIN_VOLUME = 0,
	MAX_VOLUME = 1,
	-- sound-roblox SR6: layer/music fades are 1-4 s; callers choose, we only floor it at 0.
	MIN_FADE = 0,
	-- Master compressor/limiter is not added: the single fader keeps this helper tiny.
	BUS_NAME = "AudioBus",
}

export type SoundOptions = {
	volume: number?,
	looped: boolean?,
	fadeSeconds: number?,
}

export type Handle = {
	play: () -> (),
	stop: () -> (),
	destroy: () -> (),
}

export type BusOptions = {
	parent: Instance?,
	masterVolume: number?,
}

export type Bus = {
	sfx: (soundId: string, options: SoundOptions?) -> Handle,
	music: (soundId: string, options: SoundOptions?) -> Handle,
	setMasterVolume: (volume: number) -> (),
	destroy: () -> (),
}

local Audio = {}

local function clamp01(value: number): number
	return math.clamp(value, CONSTANTS.MIN_VOLUME, CONSTANTS.MAX_VOLUME)
end

local function assertSoundId(soundId: string)
	if type(soundId) ~= "string" or soundId == "" then
		error('Audio: soundId must be a non-empty string (for example "rbxassetid://123")', 3)
	end
end

local function create(className: string): Instance?
	local ok, instance = pcall(Instance.new, className)
	if ok then
		return instance
	end
	return nil
end

function Audio.new(options: BusOptions?): Bus
	local opts: BusOptions = options or {}
	local parent: Instance = opts.parent or game:GetService("SoundService")
	local master = clamp01(opts.masterVolume or CONSTANTS.DEFAULT_MASTER)

	local root = Instance.new("Folder")
	root.Name = CONSTANTS.BUS_NAME
	root.Parent = parent

	-- New API chain, or nil when the classes are unavailable.
	local fader: any = nil
	local useNewApi = false
	do
		local probe = create("AudioPlayer")
		local faderInstance = create("AudioFader")
		local output = create("AudioDeviceOutput")
		local wire = create("Wire")
		if probe and faderInstance and output and wire then
			faderInstance.Name = "Master"
			faderInstance.Parent = root
			output.Name = "Output"
			output.Parent = root;
			(wire :: any).SourceInstance = faderInstance;
			(wire :: any).TargetInstance = output
			wire.Name = "MasterToOutput"
			wire.Parent = root
			fader = faderInstance
			fader.Volume = master
			useNewApi = true
		else
			for _, extra in { probe, faderInstance, output, wire } do
				if extra then
					extra:Destroy()
				end
			end
		end
	end

	local group: SoundGroup? = nil
	if not useNewApi then
		local g = Instance.new("SoundGroup")
		g.Name = "Master"
		g.Volume = master
		g.Parent = root
		group = g
	end

	local function fadeTo(voice: Instance, volume: number, seconds: number)
		local tween = game:GetService("TweenService"):Create(voice, TweenInfo.new(seconds), { Volume = volume })
		tween:Play()
		return tween
	end

	local function makeHandle(soundId: string, opts2: SoundOptions?, defaultLooped: boolean): Handle
		assertSoundId(soundId)
		local so: SoundOptions = opts2 or {}
		local target = clamp01(so.volume or 1)
		local looped = if so.looped ~= nil then so.looped else defaultLooped
		local fade = math.max(so.fadeSeconds or 0, CONSTANTS.MIN_FADE)

		local voice: Instance
		if useNewApi then
			local player = Instance.new("AudioPlayer")
			player.Name = "Voice"
			player.Asset = soundId
			player.Looping = looped
			player.Volume = target
			player.Parent = root
			local wire = Instance.new("Wire")
			wire.Name = "VoiceToMaster"
			wire.SourceInstance = player
			wire.TargetInstance = fader
			wire.Parent = player
			voice = player
		else
			local sound = Instance.new("Sound")
			sound.Name = "Voice"
			sound.SoundId = soundId
			sound.Looped = looped
			sound.Volume = target
			sound.SoundGroup = group
			sound.Parent = root
			voice = sound
		end

		local playing = false
		local destroyed = false
		local token = 0
		local tween: Tween? = nil

		local function cancelTween()
			if tween then
				tween:Cancel()
				tween = nil
			end
		end

		local function halt()
			(voice :: any):Stop()
		end

		local function onEnded()
			if not looped then
				playing = false
			end
		end
		if useNewApi then
			(voice :: AudioPlayer).Ended:Connect(onEnded)
		else
			(voice :: Sound).Ended:Connect(onEnded)
		end

		local handle: Handle = {
			play = function()
				if playing or destroyed then
					return
				end
				playing = true
				token += 1
				cancelTween()
				if fade > 0 then
					(voice :: any).Volume = 0
				else
					(voice :: any).Volume = target
				end
				if useNewApi then
					(voice :: AudioPlayer):Play()
				else
					(voice :: Sound):Play()
				end
				if fade > 0 then
					tween = fadeTo(voice, target, fade)
				end
			end,
			stop = function()
				if not playing then
					return
				end
				playing = false
				token += 1
				local mine = token
				cancelTween()
				if fade > 0 then
					local t = fadeTo(voice, 0, fade)
					tween = t
					t.Completed:Once(function()
						if token == mine then
							halt()
						end
					end)
				else
					halt()
				end
			end,
			-- Stops at once (no fade) and frees the voice; later play/stop calls do nothing.
			destroy = function()
				if destroyed then
					return
				end
				destroyed = true
				playing = false
				token += 1
				cancelTween()
				voice:Destroy()
			end,
		}
		return handle
	end

	local bus: Bus = {
		sfx = function(soundId, soundOptions)
			return makeHandle(soundId, soundOptions, false)
		end,
		music = function(soundId, soundOptions)
			return makeHandle(soundId, soundOptions, true)
		end,
		setMasterVolume = function(volume)
			master = clamp01(volume)
			if useNewApi then
				fader.Volume = master
			elseif group then
				group.Volume = master
			end
		end,
		destroy = function()
			root:Destroy()
		end,
	}
	return bus
end

return Audio
