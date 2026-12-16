--!strict
local ReceiptLedger = require("../../src/shared/Kit/ReceiptLedger")

return function(t: any)
	t.describe("ReceiptLedger", function()
		t.it("processes a key once", function()
			local receipts: { [string]: boolean } = {}
			t.expect(ReceiptLedger.shouldProcess(receipts, "a")).toBe(true)
			t.expect(ReceiptLedger.markProcessed(receipts, "a")).toBe(true)
			t.expect(ReceiptLedger.shouldProcess(receipts, "a")).toBe(false)
			t.expect(ReceiptLedger.shouldProcess(receipts, "b")).toBe(true)
		end)
		t.it("rejects empty keys", function()
			local receipts: { [string]: boolean } = {}
			t.expect(ReceiptLedger.shouldProcess(receipts, "")).toBe(false)
			t.expect(ReceiptLedger.markProcessed(receipts, "")).toBe(false)
			t.expect(receipts[""]).toBe(nil)
		end)
		t.it("marks idempotently and never resets", function()
			local receipts: { [string]: boolean } = {}
			t.expect(ReceiptLedger.markProcessed(receipts, "a")).toBe(true)
			t.expect(ReceiptLedger.markProcessed(receipts, "a")).toBe(true)
			t.expect(receipts.a).toBe(true)
		end)
		t.it("is frozen", function()
			t.expect(table.isfrozen(ReceiptLedger)).toBe(true)
		end)
	end)
end
