# Tallyline CLI and MCP server

Tallyline keeps invoice ledgers. This package gives you two ways to work with a
ledger file:

- `tally`, a command line tool that prints JSON.
- `tally-mcp`, an MCP server over stdio with the same operations as tools.

## Install

```bash
npm install -g github:haritha1313/tallyline-cli#semver:^1
```

## Use the CLI

```bash
tally list --status open
tally total --by category --currency EUR --status paid
tally overdue --as-of 2026-11-30
tally aging --as-of 2026-11-30 --currency EUR
```

The ledger defaults to `./invoices.json`. Pass `--file <path>` for another one.
Every result has a `generatedBy` field that names the version that made it.

## Use the MCP server

```json
{
  "mcpServers": {
    "tallyline": { "command": "tally-mcp" }
  }
}
```

Tools: `list_invoices`, `total_invoices`, `overdue_invoices`, `find_duplicates`,
`aging_report`.

## Currency

Each invoice has its own currency. Totals convert every invoice with the rates
in the ledger's `rates` object, which hold units per 1 USD.
