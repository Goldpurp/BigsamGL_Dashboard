# Legacy data migration and post-invoice cargo allocation

The dashboard now demonstrates two linked mock workflows:

1. Administrators can stage the company’s old Microsoft 365 records and continue from them instead of starting again.
2. Finance can create an invoice before a shipment is known. Operations assigns the invoiced client cargo to a confirmed air or sea movement later.

The browser workflow is a preview for API integration. Production imports, uniqueness checks, invoice edits and cargo assignments must be enforced by the server and database.

## Legacy Microsoft 365 import

The Data Management page accepts `.xlsx`, CSV and TSV files up to 10 MB in the mock interface. An old `.xls` workbook should be saved as `.xlsx` in Microsoft 365 before upload. Large production files should be uploaded directly to the API and processed by a background job rather than parsed in the browser.

Recognised client columns include:

- Client ID / customer number
- Client name / customer name / company
- Phone number / mobile
- Email
- Branch / office / origin / sending from

Recognised invoice columns include:

- Client ID and client name
- Invoice number
- Invoice type (`Sales invoice` or `Credit note`)
- Issuing branch
- Currency
- Payment status
- Amount and balance
- Invoice date and due date

The preview classifies every source row as `Ready`, `Duplicate`, `Needs review` or `Invalid`. Only `Ready` rows are committed. Exact name, phone, email and invoice-number matches are never silently replaced. Missing client links, issuer/currency differences and incomplete amounts remain outside the live records until corrected.

Recommended API flow:

- `POST /api/admin/data-imports` — multipart upload into quarantine; return an import ID.
- `GET /api/admin/data-imports/{importId}` — progress, detected sheets and row counts.
- `GET /api/admin/data-imports/{importId}/preview?state=&kind=&cursor=` — paginated review rows.
- `PATCH /api/admin/data-imports/{importId}/rows/{rowId}` — approved mapping correction with a reason.
- `POST /api/admin/data-imports/{importId}/commit` — transactionally add only approved rows.
- `GET /api/admin/data-imports/{importId}/result` — created IDs, skipped rows and downloadable error sheet.

Production controls:

- Require the `data:manage` permission and fresh administrator authentication.
- Check file signatures, size and extension; reject macro-enabled files, encrypted workbooks and unexpected archives.
- Virus-scan quarantined files and never evaluate workbook formulas, links or macros.
- Encrypt the source file and staging data, set a short retention period and restrict storage access to the import worker.
- Create a SHA-256 file fingerprint and idempotency key so the same source cannot be committed twice accidentally.
- Stage normalized rows separately from live clients and invoices.
- Repeat all uniqueness checks inside the commit transaction with database unique indexes.
- Store the source sheet, row number, original value, normalized value, decision, user and time.
- Commit in bounded batches with resumable background jobs, progress events and a final reconciliation report.
- Keep the source invoice date and number. Mark imported records with their batch ID instead of rewriting history.

## Invoice rules

An invoice stores the client name and ID, immutable invoice number, document type, issuer branch, issuer currency, amount, balance, payment status, issue date, due date and last edit details.

The server must enforce the issuer currency:

- Manchester → GBP
- Lagos → NGN
- Guangzhou → CNY

New company invoice numbers come from the API as atomic, cryptographically random `BGL{12 digits}INV` references. Imported historical numbers are preserved but must remain unique. Once an invoice is issued, its number, client, issuer and currency remain immutable. Editable financial fields use optimistic concurrency (`rowVersion`) and create an immutable before/after audit event.

Recommended endpoints:

- `POST /api/finance/invoices`
- `GET /api/finance/invoices?query=&type=&paymentStatus=&currency=&cargoStatus=&cursor=`
- `PATCH /api/finance/invoices/{invoiceId}`
- `GET /api/finance/invoices/{invoiceId}/history`

Credit notes adjust money only and cannot be assigned to cargo. A sales invoice with an active cargo allocation cannot be changed into a credit note until the allocation is cancelled.

## Cargo allocation after invoice

Cargo allocation is separate from booking and invoicing. An invoiced client can remain `Unassigned` while operations waits for the real route. Later, staff choose `Air` or `Sea`, optionally select an existing shipment, and add the confirmed transport details.

Sea allocation fields:

- Shipment/batch
- Container type
- Container number
- Shipping line
- Planned departure

Air allocation fields:

- Shipment/batch
- Airline
- Airway bill number
- Flight number
- Planned departure

Every allocation has `Planned`, `Confirmed`, `Loaded` or `Cancelled` status, a note, editor and timestamps. Changing the shipment removes the client from the former shipment only when no other active allocation still needs that client there, then adds the client to the new shipment.

Recommended endpoints:

- `GET /api/operations/cargo-allocations?query=&mode=&status=&assignment=&cursor=`
- `POST /api/operations/cargo-allocations`
- `PATCH /api/operations/cargo-allocations/{allocationId}`
- `GET /api/operations/cargo-allocations/{allocationId}/history`
- `POST /api/operations/cargo-allocations/{allocationId}/cancel`

Use foreign keys to invoices, clients and optional shipments. Keep an indexed current-allocation view for daily work and immutable allocation events for history. If split cargo is introduced later, use allocation lines with piece count, weight and volume instead of changing the invoice model.
