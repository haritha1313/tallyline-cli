# Changelog

## 1.2.1

- Fix: reject negative `--grace-days` and `--window-days` values with a clear error.

## 1.2.0

- New: tally duplicates and the find_duplicates MCP tool find invoices entered twice.

## 1.1.0

- Fix: totals in another currency are now exact to the cent. 1.0.0 rounded each converted invoice to whole units.

## 1.0.0

- First release: `tally list`, `tally total`, `tally overdue`, and the
  `tally-mcp` server with the same three tools.
