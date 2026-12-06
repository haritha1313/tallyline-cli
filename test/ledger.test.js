import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { agingReport, listInvoices, loadLedger, overdueInvoices, totalInvoices } from "../src/ledger.js"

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

test("aging puts every open invoice in one bucket", () => {
  const result = agingReport(ledger, { asOf: "2026-11-30", currency: "USD" })
  const open = listInvoices(ledger, { status: "open" }).count
  const counted = Object.values(result.buckets).reduce((sum, b) => sum + b.count, 0)
  assert.equal(counted, open)
})

test("aging counts an invoice due on the as-of date as current", () => {
  const one = { rates: { USD: 1 }, invoices: [{ id: "a", customer: "c", status: "open", due: "2026-11-30", amount: 10, currency: "USD" }] }
  assert.equal(agingReport(one, { asOf: "2026-11-30" }).buckets.current.count, 1)
  assert.equal(agingReport(one, { asOf: "2026-12-30" }).buckets["1-30"].count, 1)
  assert.equal(agingReport(one, { asOf: "2026-12-31" }).buckets["31-60"].count, 1)
})
