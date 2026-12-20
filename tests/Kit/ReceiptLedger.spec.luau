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
		t.it("treats timestamped entries as processed", function()
			local receipts: { [string]: number } = {}
			t.expect(ReceiptLedger.record(receipts, "r1", 100)).toBe(true)
			t.expect(ReceiptLedger.shouldProcess(receipts, "r1")).toBe(false)
			t.expect(receipts.r1).toBe(100)
			t.expect(ReceiptLedger.record(receipts, "r1", 200)).toBe(true)
			t.expect(receipts.r1).toBe(100)
			t.expect(ReceiptLedger.markProcessed(receipts, "r1")).toBe(true)
			t.expect(receipts.r1).toBe(100)
		end)
		t.it("rejects empty keys and invalid timestamps", function()
			local receipts: { [string]: any } = {}
			t.expect(ReceiptLedger.shouldProcess(receipts, "")).toBe(false)
			t.expect(ReceiptLedger.markProcessed(receipts, "")).toBe(false)
			t.expect(ReceiptLedger.record(receipts, "", 10)).toBe(false)
			t.expect(ReceiptLedger.record(receipts, "bad", -1)).toBe(false)
			t.expect(ReceiptLedger.record(receipts, "nan", 0 / 0)).toBe(false)
			t.expect(receipts[""]).toBe(nil)
			t.expect(receipts.bad).toBe(nil)
		end)
		t.it("prunes oldest receipts down to maxCount deterministically", function()
			local receipts: { [string]: number } = {
				oldest = 10,
				tie_b = 20,
				tie_a = 20,
				newest = 30,
			}
			t.expect(ReceiptLedger.prune(receipts, 2)).toBe(2)
			t.expect(receipts.oldest).toBe(nil)
			t.expect(receipts.tie_a).toBe(nil)
			t.expect(receipts.tie_b).toBe(20)
			t.expect(receipts.newest).toBe(30)
			t.expect(ReceiptLedger.prune(receipts, 2)).toBe(0)
		end)
		t.it("is frozen", function()
			t.expect(table.isfrozen(ReceiptLedger)).toBe(true)
		end)
	end)
end
