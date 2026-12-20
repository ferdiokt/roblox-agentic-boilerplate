--!strict
-- Owns MarketplaceService.ProcessReceipt (Roblox allows only one handler).
-- Register developer-product grants with PurchaseService.register(productId, grant).
--
-- Safety contract:
--   1. Grants must NOT yield, prompt, or wait; mutate only the player's profile data via DataService.
--   2. The receipt id is recorded in data.Receipts and pruned to MAX_RECEIPTS oldest entries.
--   3. PurchaseGranted is returned ONLY after DataService.waitForSave confirms the receipt persisted.

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local DataService = require(script.Parent.DataService)
local ReceiptLedger = require(ReplicatedStorage.Shared.Kit.ReceiptLedger)

export type Grant = (player: Player) -> boolean

local MAX_RECEIPTS = 100

local PurchaseService = {}

local products: { [number]: Grant } = {}

function PurchaseService.register(productId: number, grant: Grant)
	assert(type(productId) == "number" and productId > 0 and productId == math.floor(productId), "invalid productId")
	assert(type(grant) == "function", "grant must be a function")
	assert(products[productId] == nil, `PurchaseService: product {productId} already registered`)
	products[productId] = grant
end

local function processReceipt(receipt: { [string]: any }): Enum.ProductPurchaseDecision
	local purchaseId = tostring(receipt.PurchaseId or "")
	if purchaseId == "" then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local player = Players:GetPlayerByUserId(receipt.PlayerId)
	local data = if player then DataService.get(player) else nil
	if not player or not data then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if type(data.Receipts) ~= "table" then
		data.Receipts = {}
	end
	if ReceiptLedger.shouldProcess(data.Receipts, purchaseId) then
		local grant = products[receipt.ProductId]
		if not grant then
			warn(`[PurchaseService] No grant registered for product {receipt.ProductId}`)
			return Enum.ProductPurchaseDecision.NotProcessedYet
		end
		local ok, granted = pcall(grant, player)
		if not ok then
			warn(`[PurchaseService] Grant for product {receipt.ProductId} failed: {granted}`)
			return Enum.ProductPurchaseDecision.NotProcessedYet
		end
		if granted ~= true or DataService.get(player) ~= data then
			return Enum.ProductPurchaseDecision.NotProcessedYet
		end
		ReceiptLedger.record(data.Receipts, purchaseId, os.time())
		ReceiptLedger.prune(data.Receipts, MAX_RECEIPTS)
	end
	local saved = DataService.waitForSave(player, function(snapshot)
		return type(snapshot.Receipts) == "table" and snapshot.Receipts[purchaseId] ~= nil
	end)
	return if saved then Enum.ProductPurchaseDecision.PurchaseGranted else Enum.ProductPurchaseDecision.NotProcessedYet
end

function PurchaseService.start()
	MarketplaceService.ProcessReceipt = processReceipt
end

function PurchaseService.destroy()
	MarketplaceService.ProcessReceipt = nil :: any
end

return PurchaseService
