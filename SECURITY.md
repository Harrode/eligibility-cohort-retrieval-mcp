# Security and Data Policy

This MCP package is synthetic-only.

## Allowed Data

- Synthetic patient IDs in the form `SYN-Pxxx`.
- Synthetic CSV, JSONL, XML, and TXT examples created for validation.
- Public documentation and competition demonstration material.

## Disallowed Data

- Real patient records.
- Names, phone numbers, identity numbers, addresses, medical-record numbers, or admission numbers from real systems.
- Exported hospital databases or screenshots containing identifiable health information.

## Before Public Deployment

Run:

```bash
npm run privacy-check
```

Then run:

```bash
npm test
```
