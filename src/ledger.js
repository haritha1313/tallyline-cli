import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { VERSION } from "./version.js"

export const GENERATED_BY = `tally ${VERSION}`

export class TallyError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

export function loadLedger(file = "invoices.json") {
  const path = resolve(process.cwd(), file)
  let text
  try {
    text = readFileSync(path, "utf8")
  } catch {
    throw new TallyError("ledger_not_found", `No ledger at ${path}. Pass --file <path>.`)
  }
  const ledger = JSON.parse(text)
  if (!Array.isArray(ledger.invoices) || ledger.rates == null) {
    throw new TallyError("ledger_invalid", `${path} is not a Tallyline ledger.`)
  }
  return ledger
}

/** Converts an amount between currencies with the ledger's rates (units per 1 USD). */
export function convert(amount, from, to, rates) {
  if (rates[from] == null || rates[to] == null) {
    throw new TallyError("unknown_currency", `No rate for ${rates[from] == null ? from : to}.`)
  }
  const value = (amount / rates[from]) * rates[to]
  return Math.round(value * 100) / 100
}

export function listInvoices(ledger, { status, customer } = {}) {
  const invoices = ledger.invoices.filter(
    (inv) => (status == null || inv.status === status) && (customer == null || inv.customer === customer)
  )
  return { count: invoices.length, invoices, generatedBy: GENERATED_BY }
}

const GROUPS = {
  category: (inv) => inv.category,
  customer: (inv) => inv.customer,
  month: (inv) => inv.issued.slice(0, 7),
}

export function totalInvoices(ledger, { by = "category", currency = "USD", status } = {}) {
  const group = GROUPS[by]
  if (group == null) throw new TallyError("invalid_group", `--by must be one of ${Object.keys(GROUPS).join(", ")}.`)
  const totals = {}
  for (const inv of ledger.invoices) {
    if (status != null && inv.status !== status) continue
    const key = group(inv)
    totals[key] = (totals[key] ?? 0) + convert(inv.amount, inv.currency, currency, ledger.rates)
  }
  for (const key of Object.keys(totals)) totals[key] = Math.round(totals[key] * 100) / 100
  return { currency, by, status: status ?? "any", totals, generatedBy: GENERATED_BY }
}

function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

export function overdueInvoices(ledger, { asOf, graceDays = 0 } = {}) {
  if (asOf == null || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    throw new TallyError("invalid_date", "--as-of must be a date like 2026-11-30.")
  }
  const customers = new Map((ledger.customers ?? []).map((c) => [c.id, c]))
  const invoices = ledger.invoices
    .filter((inv) => inv.status === "open" && daysBetween(inv.due, asOf) > graceDays)
    .map((inv) => ({
      ...inv,
      daysOverdue: daysBetween(inv.due, asOf),
      contact: customers.get(inv.customer)?.email ?? null,
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue)
  return { asOf, graceDays, count: invoices.length, invoices, generatedBy: GENERATED_BY }
}

/** Invoices that look like the same bill entered twice: same customer, amount, and currency, issued close together. */
export function findDuplicates(ledger, { windowDays = 3 } = {}) {
  const sorted = [...ledger.invoices].sort((a, b) => a.issued.localeCompare(b.issued))
  const pairs = []
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]
      const b = sorted[j]
      if (daysBetween(a.issued, b.issued) > windowDays) break
      if (a.customer === b.customer && a.amount === b.amount && a.currency === b.currency) {
        pairs.push({ original: a.id, duplicate: b.id, customer: a.customer, amount: a.amount, currency: a.currency, daysApart: daysBetween(a.issued, b.issued) })
      }
    }
  }
  return { windowDays, count: pairs.length, pairs, generatedBy: GENERATED_BY }
}

const AGING_BUCKETS = [
  { name: "current", fits: (days) => days <= 0 },
  { name: "1-30", fits: (days) => days >= 1 && days <= 30 },
  { name: "31-60", fits: (days) => days >= 31 && days <= 60 },
  { name: "61-90", fits: (days) => days >= 61 && days <= 90 },
  { name: "90+", fits: (days) => days > 90 },
]

/**
 * Accounts receivable aging: open invoices grouped by how many days past due
 * they are on a date, with totals in one currency, overall and per customer.
 * An invoice due on the as-of date is current; one day later it is in 1-30.
 */
export function agingReport(ledger, { asOf, currency = "USD" } = {}) {
  if (asOf == null || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    throw new TallyError("invalid_date", "--as-of must be a date like 2026-11-30.")
  }
  const empty = () => Object.fromEntries(AGING_BUCKETS.map((b) => [b.name, { count: 0, total: 0 }]))
  const buckets = empty()
  const byCustomer = {}
  for (const inv of ledger.invoices) {
    if (inv.status !== "open") continue
    const days = daysBetween(inv.due, asOf)
    const bucket = AGING_BUCKETS.find((b) => b.fits(days)).name
    const amount = convert(inv.amount, inv.currency, currency, ledger.rates)
    byCustomer[inv.customer] ??= empty()
    for (const target of [buckets, byCustomer[inv.customer]]) {
      target[bucket].count += 1
      target[bucket].total += amount
    }
  }
  const round = (rows) => {
    for (const row of Object.values(rows)) row.total = Math.round(row.total * 100) / 100
    return rows
  }
  round(buckets)
  for (const rows of Object.values(byCustomer)) round(rows)
  return { asOf, currency, buckets, byCustomer, generatedBy: GENERATED_BY }
}
