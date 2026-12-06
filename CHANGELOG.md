# Changelog

## Unreleased

- New: tally aging and the aging_report MCP tool group open invoices by days past due (current, 1-30, 31-60, 61-90, 90+), with totals in one currency, overall and per customer.

## 1.2.0

- New: tally duplicates and the find_duplicates MCP tool find invoices entered twice.

## 1.1.0

- Fix: totals in another currency are now exact to the cent. 1.0.0 rounded each converted invoice to whole units.

## 1.0.0

- First release: `tally list`, `tally total`, `tally overdue`, and the
  `tally-mcp` server with the same three tools.
