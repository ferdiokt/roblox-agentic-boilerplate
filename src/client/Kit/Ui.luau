--!strict
-- Phone-first UI builders. Pure instance construction: no screens, remotes or service calls beyond
-- task.delay for toast cleanup. Every instance is named and parented. Sizes follow roblox-ui-layout
-- section 4 and roblox-ui-mobile section 4 (Galaxy A06 safe frame 705x280 is the design target).

local CONSTANTS = {
	-- roblox-ui-layout s4: hit area is 44x44 px or more (Roblox top bar cells, WCAG, Apple HIG).
	MIN_TOUCH = 44,
	-- roblox-ui-layout s4: menu/HUD button default 0.09 vh ~ 34 px visible, hit area 44; default width 120.
	BUTTON_SIZE = UDim2.fromOffset(120, 44),
	-- roblox-ui-layout s4: HUD label 12 px bold with stroke/plate, currency about 14, panel body 14.
	LABEL_TEXT_SIZE = 14,
	COUNTER_TEXT_SIZE = 14,
	BUTTON_TEXT_SIZE = 14,
	-- roblox-ui-layout s4: hard floor MinTextSize 9; readable HUD text never under 12.
	MIN_TEXT_SIZE = 12,
	-- roblox-ui-layout s4: currency row height 0.06 vh (22 px); label rows are one text line.
	LABEL_SIZE = UDim2.fromOffset(160, 22),
	COUNTER_SIZE = UDim2.fromOffset(120, 22),
	-- roblox-ui-layout s4: gap between buttons 0.02 vh (8 px); list padding uses the same value.
	GAP = 8,
	-- roblox-ui-layout s4: edge margin sides 13 px; used as inner padding of panels/toasts.
	PADDING = 13,
	-- roblox-ui-mobile s4: panel median 0.45 of the screen width x 0.72 of its height (scale, not offset),
	-- with a UISizeConstraint maximum so tablets and desktop stop growing (roblox-ui-layout s4).
	PANEL_SIZE = UDim2.fromScale(0.45, 0.72),
	PANEL_MAX = Vector2.new(640, 420),
	PANEL_MIN = Vector2.new(160, 88),
	-- roblox-ui-layout s2: toasts sit top centre under the bar, one short line; 14 px text on a plate.
	TOAST_WIDTH = 280,
	TOAST_TOP = 8,
	TOAST_DURATION = 3,
	-- roblox-ui-layout s4: bar is a thin readout (HP/XP), 125x20 on phones for health.
	BAR_SIZE = UDim2.fromOffset(125, 20),
	-- Opaque plates and a stroke keep small text legible over the world (roblox-ui-layout s4).
	PLATE_COLOR = Color3.fromRGB(24, 26, 32),
	PLATE_TRANSPARENCY = 0.1,
	BUTTON_COLOR = Color3.fromRGB(52, 120, 246),
	BAR_FILL_COLOR = Color3.fromRGB(76, 200, 112),
	TEXT_COLOR = Color3.new(1, 1, 1),
	CORNER = UDim.new(0, 8),
	FONT = Font.fromEnum(Enum.Font.GothamBold),
}

export type Options = {
	name: string?,
	text: string?,
	size: UDim2?,
	position: UDim2?,
	anchorPoint: Vector2?,
	layoutOrder: number?,
}

export type PanelOptions = {
	size: UDim2?,
	position: UDim2?,
	anchorPoint: Vector2?,
	layoutOrder: number?,
}

export type CounterOptions = Options & {
	value: number?,
}

export type ButtonOptions = Options & {
	onActivated: (() -> ())?,
}

export type BarOptions = Options & {
	ratio: number?,
	color: Color3?,
}

export type RowOptions = {
	size: UDim2?,
	position: UDim2?,
	anchorPoint: Vector2?,
	layoutOrder: number?,
	gap: number?,
}

local Ui = {}

local function place(
	gui: GuiObject,
	options: { size: UDim2?, position: UDim2?, anchorPoint: Vector2?, layoutOrder: number? }?
)
	if options == nil then
		return
	end
	if options.size then
		gui.Size = options.size
	end
	if options.position then
		gui.Position = options.position
	end
	if options.anchorPoint then
		gui.AnchorPoint = options.anchorPoint
	end
	if options.layoutOrder then
		gui.LayoutOrder = options.layoutOrder
	end
end

-- TextButton shares these properties but not a TextLabel type; callers pass it through `any`.
local function styleText(label: TextLabel, text: string, textSize: number)
	label.BackgroundTransparency = 1
	label.FontFace = CONSTANTS.FONT
	label.TextSize = math.max(textSize, CONSTANTS.MIN_TEXT_SIZE)
	label.TextColor3 = CONSTANTS.TEXT_COLOR
	label.TextStrokeTransparency = 0.5
	label.Text = text
end

local function corner(parent: GuiObject)
	local c = Instance.new("UICorner")
	c.Name = "Corner"
	c.CornerRadius = CONSTANTS.CORNER
	c.Parent = parent
end

function Ui.panel(parent: Instance, name: string, options: PanelOptions?): Frame
	local frame = Instance.new("Frame")
	frame.Name = name
	frame.AnchorPoint = Vector2.new(0.5, 0.5)
	frame.Position = UDim2.fromScale(0.5, 0.5)
	frame.Size = CONSTANTS.PANEL_SIZE
	frame.BackgroundColor3 = CONSTANTS.PLATE_COLOR
	frame.BackgroundTransparency = CONSTANTS.PLATE_TRANSPARENCY
	frame.BorderSizePixel = 0
	place(frame, options)
	corner(frame)

	local constraint = Instance.new("UISizeConstraint")
	constraint.Name = "SizeLimit"
	constraint.MinSize = CONSTANTS.PANEL_MIN
	constraint.MaxSize = CONSTANTS.PANEL_MAX
	constraint.Parent = frame

	local padding = Instance.new("UIPadding")
	padding.Name = "Padding"
	padding.PaddingTop = UDim.new(0, CONSTANTS.PADDING)
	padding.PaddingBottom = UDim.new(0, CONSTANTS.PADDING)
	padding.PaddingLeft = UDim.new(0, CONSTANTS.PADDING)
	padding.PaddingRight = UDim.new(0, CONSTANTS.PADDING)
	padding.Parent = frame

	frame.Parent = parent
	return frame
end

function Ui.label(parent: Instance, options: Options): TextLabel
	local label = Instance.new("TextLabel")
	label.Name = options.name or "Label"
	label.Size = CONSTANTS.LABEL_SIZE
	label.TextXAlignment = Enum.TextXAlignment.Left
	styleText(label, options.text or "", CONSTANTS.LABEL_TEXT_SIZE)
	place(label, options)
	label.Parent = parent
	return label
end

local function formatNumber(value: number): string
	local text = tostring(math.floor(value + 0.5))
	local formatted = text
	repeat
		text = formatted
		formatted = string.gsub(text, "^(-?%d+)(%d%d%d)", "%1,%2")
	until formatted == text
	return formatted
end

function Ui.counter(parent: Instance, options: CounterOptions): TextLabel
	local label = Instance.new("TextLabel")
	label.Name = options.name or "Counter"
	label.Size = CONSTANTS.COUNTER_SIZE
	label.TextXAlignment = Enum.TextXAlignment.Right
	styleText(label, options.text or formatNumber(options.value or 0), CONSTANTS.COUNTER_TEXT_SIZE)
	place(label, options)
	label.Parent = parent
	return label
end

function Ui.button(parent: Instance, options: ButtonOptions): TextButton
	local button = Instance.new("TextButton")
	button.Name = options.name or "Button"
	button.Size = CONSTANTS.BUTTON_SIZE
	button.AutoButtonColor = true
	button.BackgroundColor3 = CONSTANTS.BUTTON_COLOR
	button.BorderSizePixel = 0
	styleText(button :: any, options.text or "", CONSTANTS.BUTTON_TEXT_SIZE)
	button.BackgroundTransparency = 0
	place(button, options)
	corner(button)

	-- Hit area stays 44 px or more even when a caller asks for a smaller size.
	local constraint = Instance.new("UISizeConstraint")
	constraint.Name = "MinTouch"
	constraint.MinSize = Vector2.new(CONSTANTS.MIN_TOUCH, CONSTANTS.MIN_TOUCH)
	constraint.Parent = button

	if options.onActivated then
		button.Activated:Connect(options.onActivated)
	end
	button.Parent = parent
	return button
end

function Ui.bar(parent: Instance, options: BarOptions): (Frame, (ratio: number) -> ())
	local track = Instance.new("Frame")
	track.Name = options.name or "Bar"
	track.Size = CONSTANTS.BAR_SIZE
	track.BackgroundColor3 = CONSTANTS.PLATE_COLOR
	track.BackgroundTransparency = CONSTANTS.PLATE_TRANSPARENCY
	track.BorderSizePixel = 0
	track.ClipsDescendants = true
	place(track, options)
	corner(track)

	local fill = Instance.new("Frame")
	fill.Name = "Fill"
	fill.BackgroundColor3 = options.color or CONSTANTS.BAR_FILL_COLOR
	fill.BorderSizePixel = 0
	fill.Size = UDim2.fromScale(0, 1)
	corner(fill)
	fill.Parent = track

	local function setRatio(ratio: number)
		fill.Size = UDim2.fromScale(math.clamp(ratio, 0, 1), 1)
	end
	setRatio(options.ratio or 0)

	track.Parent = parent
	return track, setRatio
end

function Ui.row(parent: Instance, name: string, options: RowOptions?): Frame
	local frame = Instance.new("Frame")
	frame.Name = name
	frame.BackgroundTransparency = 1
	frame.BorderSizePixel = 0
	frame.Size = UDim2.fromScale(1, 0)
	frame.AutomaticSize = Enum.AutomaticSize.Y
	place(frame, options)

	local layout = Instance.new("UIListLayout")
	layout.Name = "Layout"
	layout.FillDirection = Enum.FillDirection.Vertical
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Padding = UDim.new(0, if options and options.gap then options.gap else CONSTANTS.GAP)
	layout.Parent = frame

	frame.Parent = parent
	return frame
end

function Ui.toast(parent: Instance, text: string, duration: number?): Frame
	local frame = Instance.new("Frame")
	frame.Name = "Toast"
	frame.AnchorPoint = Vector2.new(0.5, 0)
	frame.Position = UDim2.new(0.5, 0, 0, CONSTANTS.TOAST_TOP)
	frame.Size = UDim2.fromOffset(CONSTANTS.TOAST_WIDTH, 0)
	frame.AutomaticSize = Enum.AutomaticSize.Y
	frame.BackgroundColor3 = CONSTANTS.PLATE_COLOR
	frame.BackgroundTransparency = CONSTANTS.PLATE_TRANSPARENCY
	frame.BorderSizePixel = 0
	-- Marks a short-lived element for the device sweep and kit lint (roblox-ui-layout s6).
	frame:SetAttribute("KitTransient", true)
	corner(frame)

	local padding = Instance.new("UIPadding")
	padding.Name = "Padding"
	padding.PaddingTop = UDim.new(0, CONSTANTS.GAP)
	padding.PaddingBottom = UDim.new(0, CONSTANTS.GAP)
	padding.PaddingLeft = UDim.new(0, CONSTANTS.PADDING)
	padding.PaddingRight = UDim.new(0, CONSTANTS.PADDING)
	padding.Parent = frame

	local label = Instance.new("TextLabel")
	label.Name = "Text"
	label.Size = UDim2.fromScale(1, 0)
	label.AutomaticSize = Enum.AutomaticSize.Y
	label.TextWrapped = true
	styleText(label, text, CONSTANTS.LABEL_TEXT_SIZE)
	label.Parent = frame

	frame.Parent = parent
	task.delay(duration or CONSTANTS.TOAST_DURATION, function()
		frame:Destroy()
	end)
	return frame
end

return Ui
