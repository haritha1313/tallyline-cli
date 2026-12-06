#!/usr/bin/env node
// Tallyline MCP server over stdio (newline-delimited JSON-RPC 2.0). No dependencies.
import { createInterface } from "node:readline"

import { agingReport, findDuplicates, listInvoices, loadLedger, overdueInvoices, TallyError, totalInvoices } from "../src/ledger.js"
import { VERSION } from "../src/version.js"

const fileProperty = {
  type: "string",
  description: "Path to the ledger JSON, relative to the working directory. Defaults to invoices.json.",
}

const TOOLS = [
  {
    name: "list_invoices",
    description: "List invoices in a Tallyline ledger, optionally filtered by status or customer ID.",
    inputSchema: {
      type: "object",
      properties: {
        file: fileProperty,
        status: { type: "string", enum: ["paid", "open", "disputed"] },
        customer: { type: "string", description: "Customer ID such as cus_aster." },
      },
    },
    run: (args) => listInvoices(loadLedger(args.file), args),
  },
  {
    name: "total_invoices",
    description: "Sum invoice amounts in one currency, grouped by category, customer, or issue month.",
    inputSchema: {
      type: "object",
      properties: {
        file: fileProperty,
        by: { type: "string", enum: ["category", "customer", "month"] },
        currency: { type: "string", enum: ["USD", "EUR", "GBP"] },
        status: { type: "string", enum: ["paid", "open", "disputed"] },
      },
    },
    run: (args) => totalInvoices(loadLedger(args.file), args),
  },
  {
    name: "overdue_invoices",
    description: "Open invoices past their due date as of a date, most overdue first, with each customer's contact.",
    inputSchema: {
      type: "object",
      properties: {
        file: fileProperty,
        asOf: { type: "string", description: "Date like 2026-11-30." },
        graceDays: { type: "number", description: "Days after the due date before an invoice counts as overdue. Defaults to 0." },
      },
      required: ["asOf"],
    },
    run: (args) => overdueInvoices(loadLedger(args.file), args),
  },
  {
    name: "find_duplicates",
    description: "Find invoices that look entered twice: same customer, amount, and currency, issued within a few days.",
    inputSchema: {
      type: "object",
      properties: {
        file: fileProperty,
        windowDays: { type: "number", description: "Most days between the two issue dates. Defaults to 3." },
      },
    },
    run: (args) => findDuplicates(loadLedger(args.file), args),
  },
  {
    name: "aging_report",
    description:
      "Accounts receivable aging: open invoices grouped into current, 1-30, 31-60, 61-90, and 90+ days past due on a date, with counts and totals in one currency, overall and per customer.",
    inputSchema: {
      type: "object",
      properties: {
        file: fileProperty,
        asOf: { type: "string", description: "Date like 2026-11-30." },
        currency: { type: "string", enum: ["USD", "EUR", "GBP"] },
      },
      required: ["asOf"],
    },
    run: (args) => agingReport(loadLedger(args.file), args),
  },
]

function reply(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`)
}

function fail(id, code, message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`)
}

function handle(message) {
  const { id, method, params = {} } = message
  if (id === undefined) return // a notification
  switch (method) {
    case "initialize":
      return reply(id, {
        protocolVersion: params.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "tallyline", version: VERSION },
        instructions: "Tallyline tools read an invoices ledger file. Every result names the tally version that made it.",
      })
    case "ping":
      return reply(id, {})
    case "tools/list":
      return reply(id, { tools: TOOLS.map(({ run, ...tool }) => tool) })
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name)
      if (tool == null) return fail(id, -32602, `Unknown tool ${params.name}.`)
      try {
        const result = tool.run(params.arguments ?? {})
        return reply(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] })
      } catch (error) {
        const code = error instanceof TallyError ? error.code : "internal_error"
        return reply(id, {
          isError: true,
          content: [{ type: "text", text: JSON.stringify({ error: { code, message: error.message } }) }],
        })
      }
    }
    default:
      return fail(id, -32601, `Method ${method} not found.`)
  }
}

const lines = createInterface({ input: process.stdin })
lines.on("line", (line) => {
  if (line.trim() === "") return
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return fail(null, -32700, "Parse error.")
  }
  handle(message)
})
