# BiGSAM Global Logistics Control Centre — authoritative backend implementation contract

**Audience:** Backend, database, security, DevOps, integration and QA teams  
**Issued:** 21 July 2026  
**Status:** Implementation authority for the current dashboard  
**API prefix:** `/api`  
**Company name:** **BiGSAM Global Logistics** (small `i`; use **BiGSAM** where space is limited)

> This document supersedes every older dashboard note wherever they conflict. In particular, do not implement retired attendance, leave, warehouse, lead, follow-up, refund, separate booking-number or separate shipment-invoice workflows. The running OpenAPI document remains the authority for transport-level syntax only after it has been updated to this business contract.

## 1. Product boundary

BiGSAM is a freight and logistics agency that receives individual customers' and partner agencies' goods, combines them into shared Air or Sea shipments, uses third-party carriers, and keeps each customer informed. It is not a shipping line operating several vessels every day.

The system must manage:

- three independently operated hubs: Manchester, Lagos and Guangzhou;
- customer contacts and their complete patronage history;
- one customer shipment and one invoice created together;
- quotations, receipts, credit notes and controlled shipping prices;
- Air and Sea manifests, customer allocations and third-party tracking;
- pickup schedules, meetings and maintenance;
- purchases, company stock, finance, double-entry accounting and reports;
- staff accounts, roles, notifications, audit history, integrations and legacy imports.

The backend—not the browser—is the authority for identity, branch, currency, permissions, numbering, calculations, duplicate checks, financial posting and audit history.

## 2. Final terminology

Use these names in APIs, OpenAPI descriptions, events and database comments:

| Use | Do not use |
|---|---|
| Customer shipment | Booking, enquiry, lead |
| Customer | Guest, prospect, account owner |
| Pickup / Delivery | Collection / Send out |
| Items | Goods where the screen means shipment items |
| Description | Package description |
| Contents | What is inside; optional |
| Chargeable weight / Cost weight | Carry weight |
| Credit / Debit | Money in / Money out |
| Credit note | Refund |
| Manifest shipment | Batch when staff mean a shared Air/Sea shipment |
| Guangzhou | Gwanzo, Gwangzo |

## 3. Remove and retire

The backend team must remove these from the active product, navigation contracts, permissions, new database work and generated SDKs. Historical rows may be retained in an inaccessible archive where law or audit policy requires it.

### 3.1 Sales CRM features

- Leads, enquiries, prospects and pipeline stages.
- Follow-ups, next actions and customer-action reminders.
- Guests, sales targets, lead owners and won/lost rate endpoints.
- Lead boards and lead-to-quotation conversion workflows.
- `lead:*`, `followup:*`, `target:*` permissions and notification triggers.

Sales now means invoices, quotations, receipts, credit notes and shipping prices.

### 3.2 My Work

- The My Work page, assigned task list and cargo-check task cards.
- Task creation/assignment/completion APIs built only for that page.
- Attendance and leave summaries embedded in a personal workspace.

Operational alerts belong in Overview and Notifications. Schedule items belong in Schedule.

### 3.3 Attendance and leave

Remove the entire implementation:

- public attendance page;
- QR/barcode attendance stations;
- geofence, device, one-time-code and location-verification flows;
- check-in, checkout and self-service attendance calendars;
- attendance reports and staff-profile attendance history;
- leave requests, balances, approvals, policies and reports;
- `attendance:*` and `leave:*` permissions, jobs, events and notifications.

Do not leave public attendance endpoints callable after the UI is removed.

### 3.4 Warehouse as a customer-cargo module

Remove:

- the Warehouse page and warehouse summary/capacity register;
- warehouse receiving and stored-customer-goods workflows;
- a separate Customer goods page;
- warehouse status as a required customer-shipment state;
- `warehouse:*` permissions created only for those screens.

Keep **basic company inventory** and **cargo item problem cases**; they are separate domains described below. Legacy warehouse endpoints may temporarily return `410 Gone` while clients migrate.

### 3.5 Duplicate pickup registers

- Retire `/api/operations/pickups` and any pickup tab in Operations.
- Keep exactly one pickup register under `/api/schedule/pickups`.
- A pickup does not create a customer shipment, invoice or manifest.

### 3.6 Separate booking and invoice creation

Remove:

- booking numbers such as `BKG-*`;
- a separate booking record required before a customer shipment;
- a standalone “create invoice” journey for a shipment;
- an endpoint that creates a shipment first and expects staff to create its invoice later;
- an endpoint that creates a new invoice while adding a line to a manifest.

The protected invoice number is the customer shipment ID. Starting a customer shipment creates its invoice atomically. A manifest line attaches an already-created customer shipment.

### 3.7 Refunds

- Remove refund requests, refund approvals, refund statuses and refund transaction categories.
- Do not transfer money back to a customer through this product.
- Use credit notes and later credit application.

A void/reversal remains available only to correct an erroneous accounting or receipt posting; it is not a customer refund and must preserve the original row.

### 3.8 Client/contact fields no longer used

For **client contacts**, remove:

- Active, Inactive, Dormant and Do-not-contact status;
- record owner, account manager and sales owner;
- company/organisation as a required client-contact field;
- invoice number during client creation;
- branch selection by ordinary staff;
- shareholder, service partner and partner-agency contact types from the active Contacts feature.

Active Contacts consists of **Clients**, **Suppliers** and **Directors**. Directors are permission-restricted. Historical shareholder/partner rows can be archived or migrated to a secure governance system outside this dashboard.

### 3.9 Shipment and manifest fields no longer used

- Receiver phone and receiver email; keep receiver name only.
- Air dimensions entered in this dashboard; staff manually determine the final chargeable weight.
- Airway-bill/load-number fields on the customer-shipment creation form.
- Manifest status, issue, publish, approval and cancellation workflow.
- Road as a manifest method; a manifest is Air or Sea.
- Editing a system-issued invoice number.
- Invoice payment terms on the customer-shipment creation workflow.
- A package selector inside a single manifest-line edit form.

## 4. Branch and currency isolation

### 4.1 Hubs

| `branchId` | Display name | Default currency | Time zone |
|---|---|---|---|
| `manchester` | Manchester, UK | GBP | `Europe/London` |
| `lagos` | Lagos, Nigeria | NGN | `Africa/Lagos` |
| `guangzhou` | Guangzhou, China | CNY | `Asia/Shanghai` |

Every operational and financial row must have a non-null `branch_id`. The origin hub for a new customer shipment is derived from the authenticated user's selected branch context, never accepted blindly from a request body.

### 4.2 Access rules

- Ordinary staff are fixed to their assigned hub.
- A manager sees only their assigned hub unless the account explicitly has multiple hub memberships.
- Only Super Admin can select **All branches**.
- **All branches** is read-only. A create or financial mutation must return `422 BRANCH_REQUIRED` until one real hub is selected.
- A Super Admin switching hub receives a scoped context; the switch is audited.
- Object-level authorisation must verify both permission and `branch_id` on every read and write.
- A guessed UUID from another hub must return `404`, not reveal that the object exists.
- Database row-level security or an equivalent mandatory repository scope must enforce the same boundary.

### 4.3 Financial separation

- Manchester, Lagos and Guangzhou maintain separate sales, purchases, stock, cash/bank accounts, journals and reports.
- Store each transaction in its original currency.
- Never add GBP, NGN and CNY into one total.
- A cross-branch view may show separate currency blocks or a clearly labelled converted management report.
- Converted reports must store rate, provider, base/quote currencies, rate timestamp and conversion timestamp.
- Changing a current exchange rate must never change a previously posted journal or issued document.

## 5. Identity, authentication and authorisation

### 5.1 Required auth endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/login` | Verify credentials and return short-lived access token plus current user |
| `POST` | `/api/auth/refresh` | Rotate refresh cookie and return a new access token |
| `POST` | `/api/auth/logout` | Revoke refresh session and clear cookie |
| `GET` | `/api/auth/me` | Return fresh identity, branch memberships, active branch and permissions |
| `POST` | `/api/auth/change-password` | Change own password and revoke other sessions |
| `POST` | `/api/auth/forgot-password` | Issue one-time reset challenge without account enumeration |
| `POST` | `/api/auth/reset-password` | Consume the challenge once |
| `GET` | `/api/auth/sessions` | List the user's active sessions |
| `DELETE` | `/api/auth/sessions/{sessionId}` | Revoke another session |

### 5.2 Roles

- Super Admin
- Administrator
- Operations Manager
- Sales Manager
- Finance Manager
- Staff

Customers never authenticate to this staff dashboard. Customer-facing tracking is a separate, restricted projection.

### 5.3 Session requirements

- Access token lifetime: 10–15 minutes; keep it in browser memory only.
- Refresh token: `Secure`, `HttpOnly`, `SameSite=Strict` cookie, rotated on every refresh.
- Store only a hash of the refresh token; detect token-family reuse and revoke the family.
- Revoke sessions immediately when a staff account is suspended or archived.
- Require recent authentication or step-up verification for role changes, credit-note issue, journal adjustment, bulk client notice, destructive import commit and secret rotation.
- Do not put password, token, secret, bank data or personal records in URL query strings or application logs.

### 5.4 Permission families

Use granular permissions even if roles receive bundles:

- `overview:read`, `search:use`, `notification:read`
- `client:read`, `client:create`, `client:update`, `client:history`
- `shipment:read`, `shipment:create`, `shipment:update`, `shipment:cancel`
- `sales:read`, `quotation:manage`, `invoice:update`, `receipt:read`, `price:manage`
- `credit-note:issue`, `credit-note:apply`
- `schedule:read`, `schedule:manage`, `pickup:manage`
- `manifest:read`, `manifest:manage`, `tracking:manage`, `tracking:publish`, `cargo-issue:manage`
- `supplier:manage`, `purchase:manage`, `inventory:manage`
- `finance:read`, `finance:post`, `finance:reverse`, `accounting:read`, `accounting:adjust`
- `report:read`, `report:financial`, `report:personal-data`
- `staff:read`, `staff:manage`, `director:read`
- `admin:manage`, `audit:read`, `integration:manage`, `import:manage`

There must be no attendance, leave, lead or warehouse permission families in the current product.

## 6. API-wide contract

### 6.1 Request headers

- `Authorization: Bearer <access-token>`
- `X-Correlation-ID: <uuid>`; accept one or generate it and return it.
- `Idempotency-Key: <uuid>` on every create, payment, receipt, credit application, import commit and bulk-notification request.
- `If-Match: "<row-version>"` on protected updates and deletes.
- `X-Active-Branch: manchester|lagos|guangzhou` only for a user authorised for that hub. The server still verifies membership.

### 6.2 Pagination

Every collection endpoint must support server pagination; no “load all and filter in React”.

```json
{
  "items": [],
  "page": 1,
  "pageSize": 25,
  "total": 0,
  "totalPages": 0,
  "hasNextPage": false,
  "hasPreviousPage": false
}
```

- Default `pageSize=25`; allowed values 10, 25, 50, 100; hard maximum 200.
- Support stable `sort` plus a unique ID tie-breaker.
- Very long history/tracking streams should use opaque cursor pagination.
- Summary cards must use server summary endpoints, not one page of records.

### 6.3 Dates, numbers and money

- UTC ISO-8601 timestamps in persistence and API responses.
- Business dates use `YYYY-MM-DD` and carry a branch time zone separately.
- Money uses decimal database columns, never IEEE float.
- A money object is `{ "amount": "4820.00", "currency": "GBP" }` or documented integer minor units; use one convention everywhere.
- Weights use decimal kilograms with defined precision.
- Return server-calculated subtotal, tax, total, paid, credit-applied and balance.

### 6.4 Errors

Use RFC 9457 problem details. Include a stable machine code and field errors.

```json
{
  "type": "https://api.bigsamgl.com/problems/duplicate-client",
  "title": "These client details match an existing record",
  "status": 409,
  "code": "CLIENT_MATCH_FOUND",
  "detail": "Choose the existing client or review the possible match.",
  "correlationId": "uuid",
  "errors": { "phone": ["Matches ID-04"] },
  "matches": [{ "clientId": "ID-04", "matchedFields": ["phone"] }]
}
```

Expected status codes: `400`, `401`, `403`, `404`, `409`, `412`, `422`, `429`, `500`, `503`.

### 6.5 Concurrency and deletion

- Return `rowVersion` or an `ETag` on mutable resources.
- Reject stale writes with `412 PRECONDITION_FAILED` and return the current safe summary.
- Business records are archived, cancelled or reversed; do not hard-delete financial or audited records.
- A user-facing “delete pickup” is a soft delete from the active register with immutable audit history.

## 7. Clients and contacts

### 7.1 Client model

The client contact register contains only:

```json
{
  "id": "ID-01",
  "name": "Maya Thompson",
  "phone": "+44 7700 900184",
  "email": "maya@example.com",
  "addedAt": "2026-07-21T12:30:00Z",
  "branchId": "manchester"
}
```

- `name`: required; trim/collapse whitespace and title-case each name part.
- `phone`: required; store display value plus normalized E.164/search value.
- `email`: optional; normalize lowercase; empty is `null`, not an empty unique value.
- `addedAt`: server clock, immutable.
- `branchId`: derived from active hub; ordinary create requests must not choose it.
- `id`: server sequence `ID-01`, `ID-02`, …; no `CUS-*` numbers.
- No status and no record owner.

### 7.2 Uniqueness and matching

- Exact normalized name, phone or non-null email must trigger a match before creating another client.
- Exact matches cannot be ignored; the caller must use the existing client or have an Administrator merge/correct it.
- Fuzzy/possible matches return suggestions. Creating despite a possible match requires a reason and permission.
- Check concurrency again inside the create transaction; browser suggestions are only assistance.
- Preserve aliases and merge history when approved duplicates are merged.

Required endpoints:

| Method | Endpoint |
|---|---|
| `GET` | `/api/clients?search=&page=&pageSize=&addedFrom=&addedTo=` |
| `GET` | `/api/clients/{clientId}` |
| `POST` | `/api/clients/match-check` |
| `POST` | `/api/clients` |
| `PATCH` | `/api/clients/{clientId}` |
| `POST` | `/api/clients/duplicate-reviews/{reviewId}/resolve` |
| `POST` | `/api/clients/{clientId}/merge` |
| `GET` | `/api/clients/{clientId}/history?cursor=&type=&from=&to=` |
| `GET` | `/api/clients/{clientId}/summary` |
| `GET` | `/api/clients/summary/contact-completeness` |

`contact-completeness` returns total clients, count/percentage with phone, count/percentage with email and count/percentage with both, separately for the active branch.

### 7.3 Patronage, referral and loyalty summary

The summary must calculate from posted records, not editable counters:

- number of customer shipments;
- first and latest patronage dates;
- total spend by original currency;
- amount paid, credit used and balance due;
- number of successful referrals;
- loyalty points earned, spent, adjusted and available;
- shipment/manifest/tracking history for the longest retained year range.

Referral rules:

- `referredByClientId` is optional on customer-shipment create.
- It must reference another existing client.
- Award points only once after the qualifying shipment transaction commits.
- Use a loyalty ledger with idempotency key and reversal entries; never update a balance without a ledger row.

### 7.4 Other contacts

- **Suppliers:** separate supplier API, with organisation name, contact person, phone, optional email, category, branch and currency.
- **Directors:** separate permission-restricted directory; store only details needed by this dashboard. Do not expose identity/banking documents in general search or exports.
- Contact-directory rows do not have Active/Dormant/Inactive statuses. If a supplier is no longer used, archive the purchasing relationship without turning the shared contact into a customer-style status workflow.
- Do not recreate Shareholders, Service partners or Partner agencies in the active Contacts API.

## 8. Customer shipment and automatic invoice

### 8.1 One atomic operation

`POST /api/customer-shipments` is the only normal entry point for starting a shipment sale. In one database transaction it must:

1. validate active hub and permission;
2. match or create the client contact;
3. allocate the next protected invoice number;
4. create the customer shipment using that number as its public ID;
5. create the sales invoice and immutable line snapshots;
6. apply selected available credit notes, if any;
7. record any actual money received;
8. create a receipt only for money actually received;
9. post balanced accounting journals;
10. award an eligible referral exactly once;
11. append audit/outbox events;
12. commit all or roll back all.

There must never be a shipment without its invoice or an invoice-number gap caused by a failed request unless the number is recorded as a formally voided sequence item.

### 8.2 Numbering

- Invoice and customer shipment ID: `BGL0185INV`.
- Pattern: `^BGL\d{4,}INV$`.
- `BGL` and `INV` never change; the numeric middle increases globally.
- Allocate with a database sequence/locking strategy safe across multiple API nodes.
- Imported historic numbers reserve their values and advance the live sequence past the highest valid number.
- Invoice number is immutable and absent from update DTOs.

### 8.3 Create request

```json
{
  "client": {
    "existingClientId": null,
    "name": "David Ayeni",
    "phone": "07344 397646",
    "email": null,
    "duplicateReviewId": null,
    "possibleMatchOverrideReason": null
  },
  "receiverName": "Kazeem Kehinde Razaq",
  "method": "Air",
  "destination": { "countryCode": "NG", "cityOrState": "Lagos", "address": "" },
  "handoverMethod": "Pickup",
  "goodsType": "Fragile",
  "description": "Four sealed customer cartons",
  "contents": null,
  "pieceCount": 4,
  "pricing": {
    "method": "Weight",
    "actualWeightKg": "32.00",
    "chargeableWeightKg": "42.00",
    "boxItems": [],
    "negotiatedReason": null
  },
  "invoiceLines": [
    { "description": "Air freight — 42 kg", "quantity": "42", "unit": "kg", "unitPrice": "8.50", "taxRate": "0" }
  ],
  "payment": {
    "state": "Partial",
    "amountPaid": "100.00",
    "method": "BankTransfer",
    "reference": "BANK-REF-123"
  },
  "creditApplications": [],
  "referredByClientId": null,
  "customerNote": null
}
```

### 8.4 Field rules

- `client.name` and `client.phone`: required; email optional.
- New client is saved automatically to the active hub only after the full operation succeeds.
- `receiverName`: required; receiver phone/email do not exist in this workflow.
- `method`: required `Air` or `Sea`, selected before pricing.
- Origin hub/city/country, issuer and currency: server-derived from active hub.
- Destination country plus city/state: required and dynamic; do not use a fixed Manchester/Lagos/Guangzhou route list.
- Reject destination equal to the origin hub.
- `handoverMethod`: `Pickup` or `Delivery`. Delivery requires an address; Pickup may show the destination hub.
- `goodsType`: `Fragile` or `NonFragile`.
- `description`: required and separate from contents.
- `contents`: optional and empty by default.
- `pieceCount`: positive whole number.
- `customerNote`: optional and empty by default.

### 8.5 Pricing rules

`pricing.method` is one of:

1. **Weight** — standard Air cargo.
   - Require actual and chargeable/cost weight.
   - Chargeable weight must be at least actual weight.
   - Do not accept dimensions from this dashboard.
   - Record that staff entered the final manually checked chargeable weight.
2. **BoxSizesAndItems** — standard Sea cargo.
   - Require at least one approved price-catalogue item/box code and positive quantity.
   - Multiple sizes/items may be selected, for example two Large boxes and one Small box.
   - Snapshot the description, unit and price used; later catalogue edits must not alter the invoice.
3. **NegotiatedPrice** — machine, oversized or exceptional shipment.
   - Allow for Air or Sea.
   - Require an agreed amount and reason.
   - Require approval if amount is below configured route/minimum rules.

The server recalculates every invoice amount. Never trust a browser total.

### 8.6 Payment rules

States are `Paid`, `Partial`, `Unpaid`:

- Paid: `amountPaid == amountToPay`, `amountLeft == 0`.
- Partial: `0 < amountPaid < amountToPay`.
- Unpaid: `amountPaid == 0`, `amountLeft == amountToPay`.
- Receipt is generated only when `amountPaid > 0`.
- Methods: `Cash`, `Card`, `BankTransfer`.
- Card and transfer require a verified/reference value; cash receives a server-generated reference.
- Currency is the issuing hub currency unless an explicitly permitted international policy applies.

### 8.7 Shipment lifecycle

Keep payment state separate from operational movement. The minimal customer-shipment movement states are:

- `New`
- `ReadyForManifest`
- `AssignedToManifest`
- `OnTheWay`
- `Delivered`
- `Cancelled`

Do not recreate a Warehouse page from these states. Every state change needs actor, timestamp, reason, source and audit event.

### 8.8 Shipment endpoints

| Method | Endpoint | Notes |
|---|---|---|
| `GET` | `/api/customer-shipments` | Filters: search, payment state, movement state, method, date, destination, manifest |
| `GET` | `/api/customer-shipments/summary` | Counts and monetary blocks by one currency |
| `POST` | `/api/customer-shipments` | Atomic shipment/invoice/payment flow |
| `GET` | `/api/customer-shipments/{invoiceNumber}` | Full permitted detail |
| `PATCH` | `/api/customer-shipments/{invoiceNumber}` | Non-financial editable fields only, versioned |
| `POST` | `/api/customer-shipments/{invoiceNumber}/cancel` | Caution, reason and accounting checks |
| `GET` | `/api/customer-shipments/{invoiceNumber}/timeline` | Cursor-paginated full history |
| `GET` | `/api/customer-shipments/recent-updates` | Overview feed scoped to branch |
| `GET` | `/api/customer-shipments/manifest-warnings` | Missing manifest/carrier/date or unresolved item issue |

## 9. Sales documents

### 9.1 Quotations

- Server-issued `BGL{sequence}QTE` number.
- Customer, route, method, lines, currency, tax, expiry, note and state.
- States: Draft, Sent, Accepted, Declined, Expired.
- Accepted quotation can prefill a new customer-shipment request, but the shipment transaction still allocates its own invoice number.
- Quotation amounts do not post to finance/accounting.

### 9.2 Invoice editing

The invoice is created by the customer-shipment operation. Invoice pages are for view, allowed edits, print/download and payment follow-up.

Immutable:

- invoice number;
- client ID;
- branch/issuer;
- currency;
- original creation timestamp.

Before any payment or credit application, authorised staff may edit line description, quantity, unit, rate, tax, customer display corrections and note. The server recalculates totals.

After financial posting, do not rewrite history. Use:

- another payment for a balance;
- a payment reversal for a posting mistake;
- a credit note for customer credit;
- a versioned non-financial correction with reason.

### 9.3 Payments and receipts

- Receipt number: `BGL{sequence}RCT`.
- Financial transaction number: `BGL{sequence}TXN`.
- One payment can create one receipt; partial invoices can have several receipts.
- Receipt stores invoice, client, branch, currency, amount, method, reference, received time and received-by staff.
- Issued receipt is immutable.
- Correct an erroneous receipt with `POST /api/finance/receipts/{id}/void`; create an equal reversal, preserve both rows and recalculate invoice balance.
- A void is not a refund and must never create a customer payout.

### 9.4 Credit notes — no refunds

Credit-note states:

- `CreditAvailable`
- `CreditPartUsed`
- `CreditUsed`
- `Voided` only for a controlled erroneous issue before use.

Rules:

- A credit note belongs to one client, branch and currency.
- Require original invoice where relevant, amount, reason and approving actor.
- Store original amount, used amount and available amount.
- When starting a new shipment, return the client's available credits and alert the user.
- Applying credit is explicit; never consume it silently.
- Apply oldest compatible credit first unless staff selects compatible notes.
- Lock credit rows during application to prevent double spend.
- Credit applies before new money received.
- A credit-only shipment creates no payment transaction and no receipt.
- Credit cannot cross branch or currency unless Finance performs an explicit audited transfer policy outside the normal shipment flow.

Accounting:

- Issue: debit Shipping service revenue/approved adjustment; credit Customer credit available.
- Apply: debit Customer credit available; credit Client invoice balances.

Required endpoints:

| Method | Endpoint |
|---|---|
| `GET` | `/api/finance/credit-notes?clientId=&state=&from=&to=` |
| `POST` | `/api/finance/credit-notes` |
| `GET` | `/api/finance/credit-notes/{creditNoteId}` |
| `GET` | `/api/finance/clients/{clientId}/available-credit?currency=` |
| `POST` | `/api/finance/invoices/{invoiceNumber}/apply-credit` |
| `POST` | `/api/finance/credit-notes/{creditNoteId}/void` |

### 9.5 Sales endpoint register

- `/api/sales/quotations`
- `/api/sales/shipping-prices`
- `/api/finance/invoices`
- `/api/finance/invoices/{invoiceNumber}`
- `/api/finance/invoices/{invoiceNumber}/payments`
- `/api/finance/receipts`
- `/api/finance/credit-notes`

There is no sales lead/follow-up API in the current scope.

### 9.6 Individual document output

Every individual sales document must have a server-rendered, versioned customer copy with BiGSAM branding and the correct issuing hub:

- `GET /api/finance/invoices/{invoiceNumber}/document?format=pdf|xlsx|docx`
- `GET /api/sales/quotations/{quotationNumber}/document?format=pdf|xlsx|docx`
- `GET /api/finance/receipts/{receiptNumber}/document?format=pdf|xlsx|docx`
- `GET /api/finance/credit-notes/{creditNoteId}/document?format=pdf|xlsx|docx`
- `POST /api/finance/invoices/{invoiceNumber}/email`
- `POST /api/sales/quotations/{quotationNumber}/email`
- `POST /api/finance/receipts/{receiptNumber}/email`

The template service must show the immutable document number, issue date/time, issuer and customer details, route/method where relevant, item lines, currency, tax, credit used, amount paid and balance. Payment account details come from protected branch settings at issue time; the browser must never provide or store them. Generated files use a template version and content hash so an auditor can prove which copy was issued.

## 10. Shipping price catalogue

The catalogue supports existing public rates from the former BiGSAM website and future staff-created groups.

Required model:

- unique code;
- category and group as managed values, not frontend-only enums;
- name and plain-language description;
- applicable origin/destination or service area;
- Air, Sea or Other service method;
- branch and currency;
- unit: kg, box, item, pallet, vehicle, service or custom;
- price kind: Fixed, From, Range or CustomQuote;
- lower/upper price where applicable;
- optional handling fee and minimum charge;
- dispatch schedule and estimated delivery wording;
- source `PublishedWebsite` or `Staff`;
- Active/Inactive catalogue state;
- version and immutable price history.

Endpoints:

- `GET /api/sales/shipping-prices`
- `GET /api/sales/shipping-prices/categories`
- `POST /api/sales/shipping-prices`
- `PATCH /api/sales/shipping-prices/{id}`
- `POST /api/sales/shipping-prices/{id}/activate`
- `POST /api/sales/shipping-prices/{id}/deactivate`
- `GET /api/sales/shipping-prices/{id}/history`

Existing invoices/quotes keep their price snapshot after a catalogue edit.

## 11. Manifests

### 11.1 Meaning

A manifest is the shared Air or Sea shipment/load. Customers' already-invoiced shipments are attached to it. It may be created empty and filled later.

Manifest fields:

- immutable internal UUID;
- server manifest number, for example `BGL00000285MNF`;
- editable unique `shipmentName` shown as shipment ID/title;
- optional editable carrier/shipment booking reference;
- manifest business date;
- method Air or Sea;
- structured origin country/city and destination country/city;
- optional shipping company/carrier connection added later;
- row version and audit timestamps;
- no operational status.

### 11.2 Separation and grouping

- Air and Sea must never be mixed in one manifest.
- Route directions are independent: UK→Lagos differs from Lagos→UK, UK→China, China→Nigeria and every other direction.
- List in this order: method → exact route → manifest date.
- Also provide an All manifests view.
- Changing method or route after customer lines exist requires an explicit guarded migration, not a simple edit.

### 11.3 Manifest line

Each line attaches one existing customer shipment by invoice number and has a stable line ID:

- invoice/shipment number and client;
- sender name, required even if equal to client;
- description;
- optional contents;
- pieces;
- actual weight;
- chargeable/cost weight where relevant;
- Pickup or Delivery handover method;
- destination city and delivery address when Delivery;
- amount/currency/payment projection for authorised reports only;
- line version and audit events.

One customer shipment may be attached to only one active manifest at a time. Reassignment requires a confirmation request showing old/new manifest, route and method. The server must reject a mode mismatch unless an authorised operation changes the customer shipment with a reason.

### 11.4 Edit operations

- General manifest edit changes only shipment name and booking reference.
- Add, edit and remove customer lines through line-specific endpoints.
- The edit-line UI receives one line; do not return a package-switch dropdown requirement.
- Removing the final line leaves an empty manifest.
- Container, airline/shipping company and provider tracking can be connected later.
- Every sensitive edit uses version token, reason where needed, caution metadata and audit.

### 11.5 Print and report projection

Operations print must include route, date, shipment name, invoice, customer/sender, pieces, actual weight, handover and destination. It must omit:

- contents;
- chargeable/cost weight;
- invoice amount;
- payment state/method;
- private finance notes.

The permission-protected full report includes all fields. Enforce this on the server; CSS hiding is not security.

### 11.6 Manifest endpoints

| Method | Endpoint |
|---|---|
| `GET` | `/api/operations/manifests` |
| `GET` | `/api/operations/manifests/summary` |
| `POST` | `/api/operations/manifests` |
| `GET` | `/api/operations/manifests/{manifestId}` |
| `PATCH` | `/api/operations/manifests/{manifestId}` |
| `GET` | `/api/operations/manifests/invoice-lookup?invoiceNumber=` |
| `POST` | `/api/operations/manifests/{manifestId}/lines` |
| `GET` | `/api/operations/manifests/{manifestId}/lines/{lineId}` |
| `PATCH` | `/api/operations/manifests/{manifestId}/lines/{lineId}` |
| `DELETE` | `/api/operations/manifests/{manifestId}/lines/{lineId}` |
| `POST` | `/api/operations/manifests/{manifestId}/reassign-line` |
| `PUT` | `/api/operations/manifests/{manifestId}/carrier-connection` |
| `GET` | `/api/operations/manifests/{manifestId}/print` |
| `POST` | `/api/operations/manifests/{manifestId}/email` |
| `GET` | `/api/operations/manifests/{manifestId}/history` |

Filters: search, method, origin, destination, exact route, date range, shipment name, carrier, invoice number and client.

## 12. Third-party tracking and customer updates

### 12.1 Tracking model

Tracking follows manifest shipments through the third-party company transporting the consolidated load. MSC is the first provider; the model must support airlines and other sea carriers.

Store:

- manifest ID;
- provider and shipping-company name;
- external tracking/container/booking/bill-of-lading reference;
- reference type: `Container`, `Booking` or `BillOfLading`;
- normalized carrier code, for example `MSC`;
- current internal status;
- provider status and raw event reference;
- last known place;
- estimated date;
- vessel name and voyage number when supplied;
- origin, destination and progress percentage when supplied;
- last successful sync and next sync;
- fetched events, staff corrections and customer-visible published events separately.

### 12.2 Provider workflow

1. Backend fetches provider data using server-held credentials.
2. Verify webhook signature or scheduled-poll response.
3. Deduplicate by provider event ID.
4. Save raw payload encrypted/restricted and normalized event as a private draft.
5. Staff reviews and may correct the public wording/place/date.
6. Staff confirms publication.
7. Outbox sends one update to each unique client attached to the manifest and updates the customer-facing website.
8. Delivery attempts and failures remain auditable.

Carrier credentials, raw secrets and unapproved event text must never reach the browser or customer website.

### 12.3 Tracking endpoints

- `GET /api/operations/tracking`
- `GET /api/operations/tracking/{manifestId}`
- `PUT /api/operations/tracking/{manifestId}/connection`
- `POST /api/operations/tracking/{manifestId}/sync`
- `POST /api/operations/tracking/{manifestId}/events/{eventId}/review`
- `POST /api/operations/tracking/{manifestId}/events/{eventId}/publish`
- `POST /api/operations/tracking/{manifestId}/manual-events`
- `POST /api/operations/tracking/{manifestId}/notify-affected-clients`
- `POST /api/integrations/tracking/webhooks/{provider}`
- `GET /api/public/tracking/{publicToken}` — customer-safe projection only

Bulk publication requires a preview count, typed confirmation, idempotency and rate-limited background job.

### 12.4 MSC direct tracking endpoint

Staff first saves the MSC container, booking, or bill-of-lading reference with
`PUT /api/operations/tracking/{manifestId}/connection`, then pulls normalized
DCSA movements with `POST /api/operations/tracking/{manifestId}/sync`. The
complete headers, typed reference values, responses, review flow, and public
website projection must match the API project's `docs/MSC_DIRECT_TRACKING.md`.

Implementation rules:

- Use MSC Integration Suite/developer access or an approved licensed tracking provider. Do not scrape the MSC website from the browser.
- Keep MSC API keys, session tokens and raw payloads server-side only.
- Encrypt or restrict raw carrier payloads because they may contain carrier data that is not meant for every staff role.
- Deduplicate by manifest connection and provider event ID.
- Return drafts only. Publishing to customers still requires the review/confirmation endpoint.
- Cache successful MSC reads long enough to avoid excessive carrier calls, but allow an authorised manual refresh when staff need it.

## 13. Global search

`GET /api/search?q=&types=&limit=` searches only records visible to the caller's active branch and permissions.

Search types:

- customer shipment/invoice;
- client;
- quotation and receipt;
- manifest and tracking connection;
- pickup/schedule;
- supplier and purchase;
- inventory item;
- transaction and credit note;
- cargo item issue.

### 13.1 Four-digit invoice lookup

When a caller enters the numeric middle of an invoice—for example `0185` from `BGL0185INV`—the search must return a joined shipment result containing:

- invoice/shipment number and customer;
- current shipment state;
- attached manifest number and shipment name;
- Air/Sea and route;
- shipping company and external booking/container reference;
- latest approved tracking event, place and expected date;
- a direct route to the customer shipment and manifest/tracking detail.

Index normalized invoice number and its numeric fragment. Exact full/fragment matches rank above fuzzy results. Do not expose other-branch records or sensitive payment fields in search snippets.

Suggested dedicated endpoint for call-centre speed:

`GET /api/search/shipment-by-invoice-fragment/{digits}`

Require 4 or more digits, limit results, log only the safe normalized query and rate-limit enumeration attempts.

## 14. Pickup schedule

Pickup is for collecting goods from an address before a customer shipment is necessarily created. The person can be new or already saved. A pickup must not silently create a client.

Fields:

- `PKU-00001` server ID;
- optional `clientId`;
- name, phone and email;
- pickup address and city;
- managing hub and currency from active context;
- date/time and branch time zone;
- Fragile/NonFragile;
- contents and optional access/handling note;
- optional expected piece count, actual weight, chargeable/cost weight and repeatable box-size quantities when known before collection;
- pickup price;
- payment method and Paid/PartPaid/Unpaid;
- pickup state Booked/DriverAssigned/Collected/Cancelled;
- optional driver/collection team;
- created/updated/deleted actors and timestamps.

Endpoints:

- `GET /api/schedule/pickups`
- `POST /api/schedule/pickups`
- `GET /api/schedule/pickups/{pickupId}`
- `PATCH /api/schedule/pickups/{pickupId}`
- `POST /api/schedule/pickups/{pickupId}/cancel`
- `DELETE /api/schedule/pickups/{pickupId}` — soft delete
- `POST /api/schedule/pickups/{pickupId}/assign-driver`
- `POST /api/schedule/pickups/{pickupId}/mark-collected`

Prevent accidental duplicate time/address/contact combinations. Collected pickups cannot be cancelled; financial corrections follow Finance controls.

## 15. Schedule and appointments

Keep separate categories:

- Pickup (the dedicated pickup API above);
- Boss meeting;
- Maintenance;
- Supplier delivery;
- Team meeting;
- Shipment check.

Appointment fields: title, category, date, start/end, branch time zone, place, people, responsible staff, reminder, optional linked record and note. Block invalid end-before-start and configured staff/location overlaps.

Endpoints:

- `GET/POST /api/appointments`
- `GET/PATCH /api/appointments/{id}`
- `POST /api/appointments/{id}/cancel`
- `POST /api/appointments/{id}/complete`
- `GET /api/appointments/conflicts`

## 16. Cargo item problems

Keep a simple issue register instead of a Warehouse feature.

Types:

- client/item mismatch;
- physical misplacement;
- missing/extra pieces;
- damage;
- wrong label;
- other.

Store invoice/manifest/line references, expected and found details, last seen place/time, severity, evidence files, internal note, customer-visible flag, hold/release state and resolution timeline.

Endpoints:

- `GET/POST /api/operations/item-issues`
- `GET/PATCH /api/operations/item-issues/{id}`
- `POST /api/operations/item-issues/{id}/evidence`
- `POST /api/operations/item-issues/{id}/resolve`
- `POST /api/operations/item-issues/{id}/notify-client`

Do not notify a customer by merely ticking `clientVisible`; require an explicit approved notification action.

## 17. Purchases and suppliers

Keep purchasing simple and separated:

1. Goods bought.
2. Services/running costs bought.
3. Payments made.
4. Suppliers.

Each purchase belongs to one hub and original currency. Store supplier/service provider, date, description, quantity/unit where relevant, amount/tax/total, payment state, payment method/reference, evidence document and optional Air/Sea/Other cost classification.

Posting a purchase payment creates a **Debit** transaction. An unpaid supplier bill creates accounts payable; payment clears it. Do not call purchase debits refunds.

Endpoints:

- `GET/POST /api/purchasing/goods`
- `GET/PATCH /api/purchasing/goods/{id}`
- `GET/POST /api/purchasing/services`
- `GET/PATCH /api/purchasing/services/{id}`
- `GET/POST /api/purchasing/payments`
- `GET/POST /api/purchasing/suppliers`
- `GET/PATCH /api/purchasing/suppliers/{id}`
- `GET /api/purchasing/summary`

Financial totals are server-calculated, branch-scoped and grouped by currency.

## 18. Basic inventory

Inventory is minimal company stock, not customer cargo and not a warehouse operations module.

Fields:

- item ID/SKU, name, category and unit;
- branch and simple location text;
- on-hand, reserved and available quantity;
- reorder point;
- optional supplier and unit cost/currency;
- derived LowStock/OutOfStock indicator, not a manually edited status.

Movements: StockIn, StockOut, Adjustment, Reserve, Release. Cross-hub transfer uses paired out/in movements and approval; it must not merge branch quantities.

Endpoints:

- `GET/POST /api/inventory/items`
- `GET/PATCH /api/inventory/items/{id}`
- `GET /api/inventory/summary`
- `GET/POST /api/inventory/movements`
- `POST /api/inventory/transfers`
- `GET /api/inventory/items/{id}/history`

Use database constraints and atomic increments; never accept a new balance calculated by the browser.

## 19. Finance

### 19.1 Purpose

Finance tracks every actual inflow and outflow for each hub independently.

Transaction direction:

- `Credit` — money received by the organisation.
- `Debit` — money paid by the organisation.

Categories:

- Credits: SalesPayment, OtherIncome, CapitalIntroduced, LoanReceived, Adjustment, Reversal.
- Debits: Purchase, Expense, LoanPayment, Adjustment, Reversal.
- There is no Refund category.

Store branch, currency, amount, direction, category, method, reference, counterparty, description, occurrence/posting times, optional invoice/purchase/manifest link, Air/Sea/Other classification, status, creator and reversal link.

### 19.2 Finance calculations

- **Sales billed:** posted sales invoice totals less issued credit notes, grouped by currency.
- **Cash received:** cleared Credit transactions for actual money, excluding credit-note application.
- **Open customer balance:** posted sales invoice total minus cleared payments minus applied credit.
- **Customer credit available:** unused credit-note liability.
- **Company costs:** posted purchase/expense Debits net of controlled reversals.
- **Net cash movement:** cleared Credits minus cleared Debits in the same branch/currency.
- Do not count invoices as cash and do not count credit application as cash.

### 19.3 Finance endpoints

- `GET /api/finance/overview?from=&to=`
- `GET /api/finance/transactions`
- `POST /api/finance/transactions`
- `GET /api/finance/transactions/{id}`
- `POST /api/finance/transactions/{id}/reverse`
- `GET /api/finance/invoices`
- `GET/PATCH /api/finance/invoices/{invoiceNumber}`
- `POST /api/finance/invoices/{invoiceNumber}/payments`
- `GET /api/finance/receipts`
- `GET /api/finance/receipts/{id}`
- `POST /api/finance/receipts/{id}/void`
- credit-note endpoints from section 9.4.

Filters: date range, direction, category, method, currency, state, Air/Sea/Other, counterparty, invoice/reference and amount range. Branch comes from server scope; only Super Admin can select another authorised branch.

## 20. Accounting

Accounting is generated from current posted app data, not static frontend examples.

### 20.1 Minimum chart of accounts

| Code | Account | Type |
|---|---|---|
| 1000 | Cash | Asset |
| 1010 | Bank | Asset |
| 1020 | Card payments clearing | Asset |
| 1100 | Client invoice balances | Asset |
| 2000 | Supplier bills payable | Liability |
| 2100 | Customer credit available | Liability |
| 3000 | Owner capital | Equity |
| 4000 | Shipping service revenue | Revenue |
| 4100 | Other income | Revenue |
| 5000 | Shipping and purchase costs | Expense |
| 5200 | Running expenses | Expense |

Add Equity as an account type even if the current mock model did not include it.

### 20.2 Automatic entries

| Event | Debit | Credit |
|---|---|---|
| Post sales invoice | 1100 Client invoice balances | 4000 Shipping service revenue |
| Receive cash/bank/card payment | 1000/1010/1020 | 1100 Client invoice balances |
| Issue credit note | 4000 or approved adjustment | 2100 Customer credit available |
| Apply customer credit | 2100 Customer credit available | 1100 Client invoice balances |
| Record unpaid supplier bill | 5000/5200 | 2000 Supplier bills payable |
| Pay supplier bill | 2000 Supplier bills payable | 1000/1010/1020 |
| Immediate paid cost | 5000/5200 | 1000/1010/1020 |
| Capital introduced | 1000/1010 | 3000 Owner capital |

Every journal must balance to the smallest currency unit before commit.

### 20.3 Accounting controls and endpoints

- Posted journal lines are immutable.
- Correction creates a linked reversing journal and, when needed, a replacement journal.
- Manual adjustment requires Finance permission, reason, evidence and dual approval over a configured threshold.
- Maintain separate ledgers by branch and currency.
- Trial balance debits must equal credits.
- Period locking prevents backdated changes after close, with a highly restricted reopen action.

Endpoints:

- `GET /api/accounting/accounts`
- `GET /api/accounting/accounts/{code}/entries`
- `GET /api/accounting/journals`
- `GET /api/accounting/journals/{id}`
- `POST /api/accounting/journals/adjustments`
- `POST /api/accounting/journals/{id}/reverse`
- `GET /api/accounting/trial-balance?asOf=`
- `GET /api/accounting/supplier-bills`
- `GET /api/accounting/reconciliation`
- `POST /api/accounting/periods/{period}/close`
- `POST /api/accounting/periods/{period}/reopen`

## 21. Reports and Office 365 exports

### 21.1 Report groups

Keep separate report areas:

- Sales: invoices, quotations, receipts, credit notes, shipping prices.
- Purchases: goods, services, payments, suppliers.
- Stock: balances and stock movements.
- Contacts: clients, suppliers and restricted directors as separate files.
- Schedule: pickups, boss meetings and maintenance.
- People: staff directory and access only; no attendance or leave.
- Operations: customer shipments, full manifests, tracking, allocations and item issues.
- Finance: transactions, open invoices, customer credit, journals and trial balance.

Every report request is branch-scoped. Super Admin selects one branch or requests a cross-branch package containing separate worksheets/files; never merge different currencies into one amount column total.

### 21.2 Export endpoints

- `GET /api/reports/catalog`
- `POST /api/reports/preview`
- `POST /api/reports/exports`
- `GET /api/reports/exports/{jobId}`
- `GET /api/reports/exports/{jobId}/download`
- `DELETE /api/reports/exports/{jobId}`

Large exports run as background jobs with permission snapshot, expiry and one-time/signed download. Audit financial and personal-data downloads.

### 21.3 Formats

- XLSX (primary; genuine Office Open XML workbook)
- CSV UTF-8 with BOM
- DOCX (genuine Office Open XML document)
- PDF
- JSON for authorised data integration

Do not rename HTML or CSV files to `.xlsx`/`.docx`.

XLSX requirements:

- real typed number, date, boolean and text cells;
- currency amount plus ISO currency column, with correct number format;
- frozen header, autofilter, table range, sensible widths and wrapped text;
- Excel-safe sheet names and unique names;
- totals use formulas where appropriate and never sum mixed currencies;
- separate sheets for branch/currency where a Super Admin export spans hubs;
- preserve leading zeros in IDs and phone numbers as text;
- escape cells beginning `=`, `+`, `-` or `@` to prevent formula injection;
- include generated time, filters, branch, time zone and report version;
- open without repair warnings in current Microsoft 365 desktop and web.

DOCX/PDF requirements:

- BiGSAM branding, readable tables, repeated headers and page numbers;
- landscape orientation for wide reports;
- correct branch/currency labels;
- no hidden commercial columns in operations manifest print.

## 22. Overview and notifications

Overview should use compact, useful backend summaries only:

- shipment/payment counts;
- recent customer-shipment updates;
- manifest warnings;
- tracking delays/exceptions;
- key finance totals separated by currency;
- pickup/schedule items that need attention.

Do not include My Work, attendance, leave or warehouse capacity.

Overview endpoints:

- `GET /api/dashboard/overview?from=&to=` — branch-scoped cards and safe recent lists.
- `GET /api/dashboard/overview/shipments` — shipment/payment counts and recent changes.
- `GET /api/dashboard/overview/manifest-warnings` — actionable manifest/tracking problems.
- `GET /api/dashboard/overview/finance` — permission-protected, currency-separated finance blocks.

Notification endpoints:

- `GET /api/notifications`
- `GET /api/notifications/unread-count`
- `POST /api/notifications/{id}/read`
- `POST /api/notifications/read-all`
- `GET/PATCH /api/notification-preferences`

Triggers include carrier delay, manifest problem, cargo item issue, payment/credit event, overdue invoice, pickup change, sensitive approval, integration failure and security event. Notification payloads carry a safe record ID/path, not confidential data.

Use an outbox/queue for email, SMS, WhatsApp and customer-site updates. Retry with backoff, dead-letter failures and prevent duplicate sends with an idempotency key.

## 23. Staff and administration

Workforce now means the staff directory and account management only.

Staff states: Pending, Active, Suspended, Archived.

Admin can:

- invite/create staff;
- assign role and permitted hub memberships;
- activate, suspend, reactivate and archive;
- revoke sessions and reset MFA/password;
- view security/audit history within permission.

Never hard-delete a staff identity that owns audit or financial records. Do not include attendance or leave fields.

Endpoints:

- `GET/POST /api/admin/staff`
- `GET/PATCH /api/admin/staff/{id}`
- `POST /api/admin/staff/{id}/suspend`
- `POST /api/admin/staff/{id}/reactivate`
- `POST /api/admin/staff/{id}/archive`
- `POST /api/admin/staff/{id}/revoke-sessions`
- `GET /api/workforce/directory`
- `GET /api/admin/roles`
- `GET /api/admin/permissions`

Require unique normalized staff email and employee number. A same-name warning should not prevent distinct real people; use strong identifiers for staff uniqueness.

## 24. Legacy Excel migration

The company continues from old data; it does not start afresh.

Import flow:

1. Upload to quarantine object storage.
2. Validate type/signature/size and virus scan.
3. Parse values without evaluating formulas, macros or external links.
4. Detect sheets/headers and let authorised staff map columns.
5. Preview normalized clients, invoices, payments and optional historic shipments.
6. Run exact/fuzzy duplicate and invoice-number checks.
7. Mark rows Ready, Duplicate, Conflict or Invalid with sheet/row source.
8. Require typed confirmation and idempotency key.
9. Commit a batch transaction or deterministic chunks with resumable progress.
10. Produce reconciliation totals and an error workbook.
11. Advance live client/invoice sequences beyond imported valid IDs.

Endpoints:

- `POST /api/imports`
- `POST /api/imports/{id}/upload`
- `GET /api/imports/{id}/sheets`
- `PUT /api/imports/{id}/mapping`
- `POST /api/imports/{id}/validate`
- `GET /api/imports/{id}/rows`
- `POST /api/imports/{id}/commit`
- `GET /api/imports/{id}/status`
- `GET /api/imports/{id}/reconciliation`
- `GET /api/imports/{id}/errors.xlsx`

Imported financial data must produce or link balanced opening journals. Do not manufacture receipts for historic amounts unless the source proves payment.

## 25. Integrations

### 25.1 Carrier tracking

- MSC first, then other sea carriers and airlines behind a stable provider adapter.
- Credentials live in a secrets manager.
- Webhook signatures, timestamps, replay protection and event idempotency are mandatory.

### 25.2 Exchange rates

- Fetch on the server from an approved provider.
- Cache with expiry and circuit breaker.
- Store every rate snapshot used for a posted conversion.
- If the provider is unavailable, return the last safe rate with a stale warning or block sensitive conversion according to policy.

Suggested endpoints:

- `GET /api/integrations/exchange-rates/latest?base=GBP`
- `GET /api/integrations/exchange-rates/history`
- `GET /api/integrations/status`

### 25.3 Capium

Capium may be used as a read/import adapter for verified legacy invoices if still required. It must not allocate new BiGSAM shipment invoice numbers or create a second invoice workflow. Credentials and API calls remain server-side.

### 25.4 Integration administration

- `GET /api/admin/integrations`
- `POST /api/admin/integrations/{provider}/test`
- `POST /api/admin/integrations/{provider}/rotate-secret`
- `GET /api/admin/integrations/{provider}/health`

Never return secret values; return only masked identifiers and last rotation/test times.

### 25.5 Protected settings and reference data

Settings that affect finance, documents and branch behaviour belong on the server and are versioned:

- legal company/branch names, addresses, registration and tax identifiers;
- approved bank/card settlement accounts per hub and currency;
- branch time zones and supported currencies;
- approved shipping units, box sizes, tax rates and negotiated-price thresholds;
- report/document templates and logo asset version;
- notification providers and customer-facing tracking base URL;
- data retention, period lock and approval thresholds.

Endpoints:

- `GET /api/settings/branches`
- `GET/PATCH /api/settings/branches/{branchId}`
- `GET/POST /api/settings/settlement-accounts`
- `PATCH /api/settings/settlement-accounts/{id}`
- `GET/PUT /api/settings/reference-data/{key}`
- `GET /api/settings/document-templates`
- `POST /api/settings/document-templates/{type}/activate`

Return masked account values to ordinary authorised views. Only the document renderer/payment service may resolve full protected details. Every settings change requires a reason, version token and audit entry; sensitive finance/security settings may require a second approver.

### 25.6 Files and evidence

All uploads use a two-step private upload flow or server proxy with content checks:

- `POST /api/files/upload-requests`
- `POST /api/files/{fileId}/complete`
- `GET /api/files/{fileId}` — metadata only
- `GET /api/files/{fileId}/download` — short-lived authorised response
- `DELETE /api/files/{fileId}` — retention-aware soft deletion where permitted

Store original name, safe generated name, size, detected MIME type, SHA-256 hash, scanner state, owner entity, branch, uploader and retention class. Never trust extension/MIME sent by the browser. Block access until malware scanning succeeds.

## 26. Audit, data governance and security

### 26.1 Immutable audit

Record every mutation and sensitive read/export:

- actor ID, role and active hub;
- action and entity type/ID;
- UTC timestamp and business date/time zone where relevant;
- correlation ID, idempotency key and safe device/session ID;
- old/new changed fields with secret/PII redaction;
- reason, approval and source IP/user-agent summary;
- outcome and failure code.

Audit endpoints:

- `GET /api/audit/events`
- `GET /api/audit/entities/{type}/{id}`
- `GET /api/audit/security-events`
- `POST /api/audit/exports`

Audit rows are append-only, hash-chained or otherwise tamper-evident, access-controlled and retained by policy.

### 26.2 Application security

- TLS 1.2+; HSTS in production.
- Strict CORS allowlist and no wildcard credentials.
- CSRF defence for cookie-backed endpoints.
- Content Security Policy, clickjacking protection and MIME sniffing protection.
- Parameterized queries/ORM bindings; no string-built SQL.
- DTO allowlists to prevent mass assignment.
- Server validation of enums, lengths, Unicode, phone/email, money, weight and file metadata.
- Output encoding and safe rich-text policy.
- Per-user/IP/device rate limits for login, search, exports and provider sync.
- Encrypt backups, storage and highly sensitive columns; keys in managed KMS.
- Private object storage with short-lived signed downloads and malware scanning.
- Secrets in a vault, never environment files committed to source control.
- Central log redaction; no tokens, passwords, full bank details or raw uploaded spreadsheets in logs.
- Dependency and container scanning, SBOM, pinned production images and patch policy.
- Daily encrypted backups, point-in-time database recovery and regularly tested restores.
- Multi-zone API/database deployment, health checks and graceful queue recovery.

### 26.3 Scaling and performance

- Stateless API nodes behind a load balancer.
- PostgreSQL primary with connection pooling; read replicas for approved report reads.
- Redis only for non-authoritative cache/rate limit/session support.
- Background queues for exports, notifications, legacy imports and carrier sync.
- Transactional outbox for reliable domain events.
- Object storage for evidence and generated documents.
- Partition large audit/tracking/timeline tables by time without breaking history search.
- Cache reference data, never user permissions or balances beyond safe invalidation.
- Use query budgets, timeouts and backpressure.

Required indexes include:

- normalized client name/phone/email;
- invoice number and numeric fragment;
- `branch_id + created_at` on business tables;
- manifest method/route/date and shipment name;
- carrier provider/external reference/event ID;
- transaction branch/currency/date/direction/category;
- journal branch/currency/posting date;
- schedule branch/date/type;
- audit entity/time and actor/time.

## 27. Database invariants

Enforce with constraints/transactions, not comments:

- every business row has valid branch ID;
- invoice number globally unique and immutable;
- client ID globally unique;
- normalized client phone unique; normalized non-null email unique; exact normalized name conflicts require controlled resolution;
- customer shipment ID equals invoice number;
- shipment has exactly one primary sales invoice;
- manifest method is Air or Sea;
- one customer shipment belongs to at most one active manifest;
- chargeable Air weight is not below actual weight;
- payment/credit amounts are non-negative and never exceed compatible balances;
- receipt amount equals its payment transaction;
- credit application cannot exceed available credit or invoice balance;
- journal debit equals credit;
- posted rows cannot be updated directly;
- row version increases on every mutable update;
- idempotency key plus operation/actor is unique for its retention window.

## 28. Domain events

Publish internal events after transaction commit through an outbox:

- `ClientCreated`, `ClientUpdated`, `ClientMerged`
- `CustomerShipmentCreated`, `CustomerShipmentUpdated`, `CustomerShipmentCancelled`
- `InvoicePosted`, `InvoiceCorrected`
- `PaymentReceived`, `PaymentReversed`, `ReceiptIssued`, `ReceiptVoided`
- `CreditNoteIssued`, `CustomerCreditApplied`
- `ManifestCreated`, `ManifestLineAdded`, `ManifestLineRemoved`, `ManifestConnectionChanged`
- `CarrierEventFetched`, `TrackingUpdatePublished`
- `PickupBooked`, `PickupChanged`, `PickupCancelled`, `PickupCollected`
- `PurchasePosted`, `StockMoved`
- `CargoIssueOpened`, `CargoIssueResolved`
- `StaffSuspended`, `StaffReactivated`
- `LegacyImportCommitted`, `ReportExported`

Consumers must be idempotent. Events must contain identifiers and safe facts, not full PII documents.

## 29. OpenAPI and SDK delivery

Backend completion includes:

- updated OpenAPI for every active endpoint and error code;
- removed/deprecated endpoints marked with retirement date;
- examples for Air/Sea/Negotiated shipment, partial payment, credit application and manifest reassignment;
- generated TypeScript client/types;
- permission matrix and branch-scope notes;
- webhook signature documentation;
- export schema/version definitions;
- Postman/Bruno collection or equivalent smoke suite;
- migration notes for legacy endpoints.

Use additive response changes during migration. Do not silently change meanings such as `refund` to `credit note` under the same enum value.

## 30. Acceptance tests

The backend is not ready until automated tests prove at least:

1. Two concurrent shipment creates receive different sequential invoice IDs.
2. A failed shipment transaction leaves no client, invoice, receipt or journal orphan.
3. Ordinary Lagos staff cannot read or mutate Manchester/Guangzhou records by ID.
4. Super Admin cannot create while All branches is active.
5. New client exact phone/email/name conflict returns a useful suggestion and blocks duplication.
6. Optional client email can be null without blocking shipment creation.
7. Receiver name is stored; receiver phone/email are absent.
8. Air rejects chargeable weight below actual and does not require dimensions.
9. Sea supports several box/item catalogue selections.
10. Negotiated price requires reason/approval rules.
11. Shipment create posts invoice, optional payment/receipt and balanced journals atomically.
12. Paid/Partial/Unpaid amounts always reconcile.
13. Available credit is shown, cannot be double-spent and never creates a cash receipt.
14. No refund endpoint or transaction category can pay money to a customer.
15. Invoice number/client/branch/currency cannot be edited.
16. Manifest attaches existing invoice shipment and cannot mix Air/Sea.
17. Manifest line reassignment requires confirmation and prevents route/method mismatch.
18. Operations manifest print omits contents, cost weight and finance fields.
19. Full manifest report is permission-protected and audited.
20. MSC duplicate webhook/event is processed once.
21. A delayed manifest notifies each linked client once per approved publication.
22. Four invoice digits find the linked shipment, manifest and latest safe tracking summary.
23. Pickup edit/cancel/delete works without creating shipment/invoice/manifest/client.
24. Inventory movements cannot overspend stock under concurrency.
25. Every journal balances and branch trial balance balances.
26. Cross-currency totals are never silently combined.
27. XLSX/DOCX open in Microsoft 365 without repair warnings and retain correct types.
28. Spreadsheet formula injection inputs are neutralized.
29. Suspended staff sessions stop working immediately.
30. Attendance, leave, lead, follow-up, My Work and warehouse endpoints are absent or return `410`.

## 31. Implementation order

### Phase 0 — remove conflicts

- Freeze/retire attendance, leave, lead/follow-up, My Work, warehouse and refund endpoints.
- Remove obsolete permissions/jobs/events.
- Publish updated OpenAPI deprecation map.

### Phase 1 — security and tenancy

- Auth/session hardening, roles/permissions, active branch context and database branch enforcement.
- Common pagination, errors, idempotency, row versions, audit and outbox.

### Phase 2 — commercial core

- Client identity/matching.
- Atomic customer shipment + invoice + payment/receipt.
- Invoice update controls, quotations and shipping price catalogue.
- Credit notes and later credit application.

### Phase 3 — operations

- Manifests and line allocation/reassignment.
- Third-party tracking and customer updates.
- Cargo item problems.
- Pickup and other schedule endpoints.
- Global four-digit invoice lookup.

### Phase 4 — back office

- Suppliers, purchases and minimal inventory.
- Finance register, accounting engine, trial balance and reconciliation.

### Phase 5 — documents and transition

- Office 365-compliant reports/exports and safe manifest print.
- Legacy Excel import and reconciliation.
- Integration health/administration, performance tests, restore test and production cutover.

## 32. Definition of done

A feature is complete only when:

- its database migration, constraints and indexes exist;
- branch and object permissions are enforced by the backend;
- create/update/reversal behaviour is transactional and idempotent;
- calculations are server-owned and covered by tests;
- audit/outbox events are present;
- list, filters, pagination, summary and search are implemented;
- OpenAPI, SDK and error examples are updated;
- security, load and branch-isolation tests pass;
- export/document output is visually and structurally verified where applicable;
- mock frontend data can be removed without changing the business workflow.

This contract is the A-to-Z backend handoff for the current BiGSAM dashboard. Any proposed change that reintroduces a retired workflow or weakens branch, finance, credit, identity or audit controls must be reviewed with product ownership before implementation.
