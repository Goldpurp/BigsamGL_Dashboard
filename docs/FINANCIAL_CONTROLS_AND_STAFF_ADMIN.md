# Financial controls and staff administration

This dashboard uses sample data. The user interface demonstrates the required workflow, but final security, uniqueness and access control must be enforced by the BiGSAM API and database.

## Company numbers

- Invoice: API-generated `BGL{12 random digits}INV`.
- Receipt: API-generated `BGL{12 random digits}RCT`.
- Transaction: `BGL000001TXN` and above.
- The browser may preview the next number, but it must never issue the final number in production.
- The API must allocate each number inside one database transaction using a database sequence and a `UNIQUE NOT NULL` index.
- A client-supplied idempotency key must make a retry return the original result instead of creating a second invoice, receipt or transaction.
- Numbers must never be reused after voiding, archiving or failed posting.

Example PostgreSQL controls:

```sql
create sequence invoice_number_seq;
create sequence receipt_number_seq;
create sequence transaction_number_seq;

alter table invoices add constraint invoices_number_unique unique (invoice_number);
alter table receipts add constraint receipts_number_unique unique (receipt_number);
alter table financial_transactions add constraint transactions_number_unique unique (transaction_number);
```

The API should format numbers from the sequence only after locking the business operation. A separate UUID should be used as the internal primary key so public numbers do not reveal database structure.

## Payments and receipts

Supported payment methods are Cash, Card and Bank transfer. The active branch policy still controls which method can be used: the Manchester office accepts all three, while Lagos customer payments use Bank transfer only. The Guangzhou policy remains configurable until confirmed.

- Card and Bank transfer use the same company settlement account in this mock, while their method, provider and payment reference remain separate.
- Cash uses a branch cash till and receives a generated cash reference.
- Do not store a card number, expiry date, PIN or CVV. Store only a payment-provider token, safe brand/last-four display, provider reference and settlement result.
- A receipt is generated only after confirmed money-in evidence.
- Voiding a receipt never deletes it. The API creates an equal, linked reversal and marks the original transaction as reversed.
- Editing a settled amount directly is blocked. Correct it with an approved reversal and a new posting.

Recommended endpoints:

```text
POST /api/invoices                         Idempotency-Key required
POST /api/invoices/{id}/payments           Idempotency-Key required
GET  /api/receipts/{receiptNumber}
POST /api/receipts/{receiptNumber}/void    Finance approval + step-up check
POST /api/transactions/money-out           Approval rules by amount
GET  /api/transactions                     Server-side filters and paging
GET  /api/service-prices
POST /api/service-prices                   Admin only
PATCH /api/service-prices/{id}             Admin only
```

Every money operation should write an append-only audit event containing the actor, time, request ID, safe device/session details, old state, new state and reason. Logs must not contain tokens, passwords, full bank details or card data.

## Ledger and accounting safety

Use double-entry posting in production. Each cleared transaction should create balanced debit and credit lines in one database transaction. Use decimal or integer minor units, never floating-point values, for stored money.

- Keep original currency and amount.
- Store the exchange-rate source, rate and rate timestamp when conversion is used.
- Reconcile card and bank settlements against provider statements.
- Restrict money-out creation and approval by role and amount.
- Require a typed confirmation and step-up authentication for refunds, reversals, large payments and account changes.
- Encrypt backups and database storage, use TLS everywhere, rotate secrets, rate-limit endpoints and alert on unusual exports or access.

## Staff account lifecycle

The dashboard supports Pending, Active, Suspended and Archived accounts.

- Creating staff requires a unique full name and unique work email.
- The database must enforce a case-insensitive unique email. A reviewed identity policy should handle genuine people who share a legal name without weakening duplicate detection.
- Pending accounts cannot sign in until their company email is verified.
- Suspending or archiving a staff member must immediately revoke all access tokens, refresh tokens, active sessions and API keys.
- Archiving is a soft delete. Finance, shipment and audit records keep the employee number for legal and operational history.
- Super Admin-only actions must be checked by the API even when a button is hidden in the interface.
- Prevent the last active Super Admin from being suspended or archived.

Recommended endpoints:

```text
POST /api/admin/staff
POST /api/admin/staff/{id}/suspend
POST /api/admin/staff/{id}/reactivate
POST /api/admin/staff/{id}/archive
GET  /api/admin/staff?query=&branch=&role=&status=&cursor=
```

All sensitive staff actions need a reason, a fresh authentication check, CSRF protection when cookie authentication is used, and an unchangeable audit entry.

## Scale and data protection

- Apply server-side pagination and indexed filters to invoices, receipts, transactions, clients and audit history.
- Use background jobs for large Office 365 exports and notify the user when the file is ready.
- Store exports in encrypted temporary storage with a short-lived, single-use download link.
- Add row-level branch rules in the API and database so Manchester, Lagos and Guangzhou staff only receive permitted rows.
- Cache safe read-only price-list data, but never cache private finance responses in shared caches.
- Use a queue/outbox for receipt emails and client notices so a failed message does not roll back a successful payment.
- Monitor duplicate attempts, failed access changes, reversal frequency, unusual download volume and reconciliation gaps.
