import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { customerSummary, findDuplicates, listInvoices, loadLedger, overdueInvoices, totalInvoices } from "../src/ledger.js"

const ledger = loadLedger(fileURLToPath(new URL("../examples/invoices.json", import.meta.url)))

test("lists invoices by status", () => {
  const paid = listInvoices(ledger, { status: "paid" })
  assert.ok(paid.count > 0)
  assert.ok(paid.invoices.every((inv) => inv.status === "paid"))
})

test("totals every category", () => {
  const result = totalInvoices(ledger, { by: "category", currency: "USD" })
  assert.deepEqual(Object.keys(result.totals).sort(), ["consulting", "hardware", "software", "support"])
})

test("overdue invoices are open and sorted", () => {
  const result = overdueInvoices(ledger, { asOf: "2026-11-30" })
  assert.ok(result.invoices.every((inv) => inv.status === "open"))
  const days = result.invoices.map((inv) => inv.daysOverdue)
  assert.deepEqual(days, [...days].sort((a, b) => b - a))
})

test("results name the version", () => {
  assert.match(listInvoices(ledger).generatedBy, /^tally \d+\.\d+\.\d+/)
})

test("rejects negative graceDays and windowDays", () => {
  assert.throws(() => overdueInvoices(ledger, { asOf: "2026-11-30", graceDays: -1 }), { code: "invalid_grace_days" })
  assert.throws(() => findDuplicates(ledger, { windowDays: -2 }), { code: "invalid_window_days" })
})

test("summarizes invoices per customer in one currency", () => {
  const result = customerSummary(ledger, { currency: "EUR" })
  assert.equal(result.currency, "EUR")
  assert.ok(result.count > 0)
  assert.ok(result.customers.every((c) => c.totals.paid >= 0 && c.totals.open >= 0))
})
