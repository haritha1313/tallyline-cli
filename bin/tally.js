#!/usr/bin/env node
import { agingReport, findDuplicates, listInvoices, loadLedger, overdueInvoices, TallyError, totalInvoices } from "../src/ledger.js"
import { VERSION } from "../src/version.js"

const HELP = `tally ${VERSION}: work with a Tallyline invoices ledger. Every command prints JSON.

Usage:
  tally list     [--status paid|open|disputed] [--customer <id>] [--file <path>]
  tally total    [--by category|customer|month] [--currency USD|EUR|GBP] [--status <status>] [--file <path>]
  tally overdue  --as-of <YYYY-MM-DD> [--grace-days <n>] [--file <path>]
  tally duplicates [--window-days <n>] [--file <path>]
  tally aging    --as-of <YYYY-MM-DD> [--currency USD|EUR|GBP] [--file <path>]
  tally --version

The ledger defaults to ./invoices.json.`

function parse(argv) {
  const [command, ...rest] = argv
  const flags = {}
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (!arg.startsWith("--")) throw new TallyError("usage_error", `Unexpected argument ${arg}.`)
    const [name, inline] = arg.slice(2).split("=", 2)
    const value = inline ?? rest[++i]
    if (value == null) throw new TallyError("usage_error", `--${name} needs a value.`)
    flags[name] = value
  }
  return { command, flags }
}

function run(argv) {
  if (argv.includes("--version") || argv.includes("-v")) return { version: VERSION }
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(`${HELP}\n`)
    return null
  }
  const { command, flags } = parse(argv)
  const ledger = loadLedger(flags.file)
  switch (command) {
    case "list":
      return listInvoices(ledger, { status: flags.status, customer: flags.customer })
    case "total":
      return totalInvoices(ledger, { by: flags.by, currency: flags.currency, status: flags.status })
    case "overdue":
      return overdueInvoices(ledger, {
        asOf: flags["as-of"],
        graceDays: flags["grace-days"] == null ? 0 : Number(flags["grace-days"]),
      })
    case "duplicates":
      return findDuplicates(ledger, { windowDays: flags["window-days"] == null ? 3 : Number(flags["window-days"]) })
    case "aging":
      return agingReport(ledger, { asOf: flags["as-of"], currency: flags.currency })
    default:
      throw new TallyError("usage_error", `Unknown command ${command}. Run tally --help.`)
  }
}

try {
  const result = run(process.argv.slice(2))
  if (result != null) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
} catch (error) {
  const code = error instanceof TallyError ? error.code : "internal_error"
  process.stderr.write(`${JSON.stringify({ error: { code, message: error.message } })}\n`)
  process.exit(code === "usage_error" ? 2 : 1)
}
