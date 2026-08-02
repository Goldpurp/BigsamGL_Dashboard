# BiGSAM Global Logistics dashboard/API alignment audit

Date checked: 23 July 2026  
Dashboard treated as latest product direction: `/Users/mac/Documents/BigsamGL_Dashboard`  
API project checked: `/Users/mac/Desktop/BigsamGL_Api`

## 1. Executive summary

The API already supports several of the newest operational decisions:

- one customer shipment creates one protected invoice number;
- invoice numbers use the `BGL0181INV` style and searchable numeric fragments;
- manifests are separate by branch, route and air/sea method;
- customer shipments can be added to manifests later;
- MSC-style manifest-owned tracking is present;
- credit notes exist instead of refunds;
- schedule pickups have create, edit, cancel and delete routes;
- global search can find a shipment/manifest/tracking record from the middle invoice digits.

The largest mismatches are:

1. The dashboard still calls two integration endpoints the API does not have.
2. Finance document routes are not yet shaped around invoice number / receipt number downloads.
3. Reports are too static for the new dashboard/report download design.
4. Contacts still expose status, owner, shareholders and service providers, which the newest app removed.
5. Retired features still have active API routes: attendance, leave, warehouse, old bookings, old customer wallet/refund, guests/leads-style entities and legacy manifest entries.
6. Auth login/refresh returns a slim user; the UI needs branch memberships, active branch and permissions to operate cleanly across UK, Nigeria and China.

## 2. Dashboard live API calls checked

The React dashboard currently makes only a few live calls when mock mode is disabled:

| Dashboard call | API status | Action |
|---|---:|---|
| `POST /api/auth/login` | Matches | Keep |
| `POST /api/auth/refresh` | Matches | Keep |
| `POST /api/auth/logout` | Matches | Keep |
| `GET /api/operations/tracking/{manifestId}` | Matches | Keep |
| `PUT /api/operations/tracking/{manifestId}/connection` | Matches | Keep |
| `POST /api/operations/tracking/{manifestId}/sync` | Matches | Keep |
| `GET /api/integrations/capium/exchange-rates/latest?base=GBP` | Missing | Replace or add compatible route |
| `GET /api/integrations/capium/invoices/{invoiceNumber}?currency=...` | Missing | Replace or add compatible route |

Recommended fix for exchange rates:

- either change the dashboard to use existing `/api/finance/currency/rates/{baseCurrency}/{quoteCurrency}`;
- or add `GET /api/integrations/exchange-rates/latest?base=GBP` returning GBP, NGN and CNY in one response.

Recommended fix for Capium invoice import:

- add the real Capium import route if still needed;
- otherwise remove the dashboard adapter and keep invoice creation only through customer shipment creation.

## 3. Features that match the latest dashboard

### Auth

Existing API:

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `POST /api/auth/change-password`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `GET /api/auth/sessions`
- `DELETE /api/auth/sessions/{sessionId}`

Status: mostly aligned.

Needed change:

- login/refresh should either return the same branch memberships, active branch and permissions as `/api/auth/me`, or the dashboard should call `/api/auth/me` immediately after login/refresh.
- the dashboard should not have to display placeholder values like `Assigned branch` or `From API`.

### Customer shipments

Existing API:

- `POST /api/customer-shipments`
- `GET /api/customer-shipments`
- `GET /api/customer-shipments/summary`
- `GET /api/customer-shipments/{invoiceNumber}`
- `PATCH /api/customer-shipments/{invoiceNumber}`
- `POST /api/customer-shipments/{invoiceNumber}/cancel`
- `GET /api/customer-shipments/{invoiceNumber}/timeline`

Status: strongly aligned.

This already supports the newest app rule:

- one shipment equals one invoice;
- invoice number is the shipment ID;
- customer can be new or existing;
- customer email is optional;
- receiver name is captured;
- origin hub comes from active branch;
- destination is dynamic;
- air/sea are separated;
- payment states support paid, unpaid and partial;
- credit notes can reduce future shipment costs.

Missing but needed:

- `GET /api/customer-shipments/recent-updates`
- `GET /api/customer-shipments/manifest-warnings`
- summary filters should support branch, method, route, payment state and date range without loading all records.

### Manifests

Existing API:

- `GET /api/operations/manifests`
- `GET /api/operations/manifests/summary`
- `POST /api/operations/manifests`
- `GET /api/operations/manifests/{manifestId}`
- `PATCH /api/operations/manifests/{manifestId}`
- `GET /api/operations/manifests/invoice-lookup?invoiceNumber=`
- `POST /api/operations/manifests/{manifestId}/lines`
- `GET /api/operations/manifests/{manifestId}/lines/{lineId}`
- `PATCH /api/operations/manifests/{manifestId}/lines/{lineId}`
- `DELETE /api/operations/manifests/{manifestId}/lines/{lineId}`
- `POST /api/operations/manifests/{manifestId}/reassign-line`
- `PUT /api/operations/manifests/{manifestId}/carrier-connection`
- `GET /api/operations/manifests/{manifestId}/print`
- `POST /api/operations/manifests/{manifestId}/email`
- `GET /api/operations/manifests/{manifestId}/history`

Status: aligned with the current dashboard.

Important rule to keep:

- manifest header edits should only change shipment name and shipment booking/reference;
- package/customer details are edited through manifest lines;
- manifest print must hide cost/payment/private contents;
- report/download can include the full controlled data.

Cleanup needed:

- remove or return `410 Gone` for the old `/api/legacy/operations/manifests` entries API when the dashboard fully moves to `/lines`.
- remove old generated docs that mention `/entries` unless kept as migration notes only.

### MSC and manifest tracking

Existing API:

- `GET /api/operations/tracking`
- `GET /api/operations/tracking/{manifestId}`
- `PUT /api/operations/tracking/{manifestId}/connection`
- `POST /api/operations/tracking/{manifestId}/sync`
- `POST /api/operations/tracking/{manifestId}/manual-events`
- `POST /api/operations/tracking/{manifestId}/events/{eventId}/review`
- `POST /api/operations/tracking/{manifestId}/events/{eventId}/publish`
- `POST /api/operations/tracking/{manifestId}/notify-affected-clients`
- `POST /api/integrations/tracking/webhooks/{provider}`
- `GET /api/public/tracking/{publicToken}`

Status: aligned.

This matches the desired model:

- staff can enter the MSC/container reference inside BiGSAM;
- API fetches/normalizes carrier movement;
- staff review what becomes public;
- customers see Bigsam-approved tracking, not direct MSC dashboard tracking.

### Global search

Existing API:

- `GET /api/search?q=&types=&limit=`
- `GET /api/search/shipment-by-invoice-fragment/{digits}`

Status: aligned.

The invoice-fragment route already searches the middle digits of `BGL0181INV` and returns:

- customer shipment;
- invoice number;
- client;
- linked manifest;
- tracking connection;
- latest approved public tracking event.

### Schedule pickups

Existing API:

- `GET /api/schedule/pickups`
- `POST /api/schedule/pickups`
- `GET /api/schedule/pickups/{pickupId}`
- `PATCH /api/schedule/pickups/{pickupId}`
- `POST /api/schedule/pickups/{pickupId}/cancel`
- `DELETE /api/schedule/pickups/{pickupId}`
- `POST /api/schedule/pickups/{pickupId}/assign-driver`
- `POST /api/schedule/pickups/{pickupId}/mark-collected`

Status: aligned.

Needed checks:

- pickup should not create a shipment or invoice automatically;
- pickup can be for a new person;
- pickup should remain under Schedule only, not Operations.

### Shipping prices

Existing API:

- `GET /api/sales/shipping-prices`
- `GET /api/sales/shipping-prices/categories`
- `POST /api/sales/shipping-prices`
- `PATCH /api/sales/shipping-prices/{id}`
- `POST /api/sales/shipping-prices/{id}/activate`
- `POST /api/sales/shipping-prices/{id}/deactivate`
- `GET /api/sales/shipping-prices/{id}/history`

Status: aligned.

Needed checks:

- prices should be branch/currency aware;
- support air weight pricing;
- support sea box-size/item pricing;
- support negotiated/manual pricing with reason;
- keep categories editable.

### Credit notes

Existing API:

- `GET /api/finance/credit-notes`
- `POST /api/finance/credit-notes`
- `GET /api/finance/credit-notes/{creditNoteId}`
- `GET /api/finance/clients/{clientId}/available-credit`
- `POST /api/finance/invoices/{invoiceNumber}/apply-credit`
- `POST /api/finance/credit-notes/{creditNoteId}/void`

Status: aligned.

Important rule to keep:

- do not add refund endpoints;
- credit notes reduce a future shipment invoice balance.

## 4. Mismatches to correct

### Finance

Current API has useful finance pieces, but the route shape does not fully match the new app.

Current API:

- `POST /api/finance/invoices`
- `GET /api/finance/invoices`
- `GET /api/finance/invoices/{id:guid}`
- `POST /api/finance/invoices/{id:guid}/issue`
- `POST /api/finance/invoices/{id:guid}/email`
- `POST /api/finance/payments`
- `GET /api/finance/transactions`
- `GET /api/finance/receipts`
- `GET /api/finance/receipts/{id:guid}`
- `GET /api/finance/receipts/{id:guid}/print`
- `GET /api/finance/invoices/{id:guid}/print`

Required changes:

- normal shipment invoices must be created only from `POST /api/customer-shipments`;
- keep `POST /api/finance/invoices` only for a controlled finance/admin special case, or retire it for shipment work;
- add `GET /api/finance/invoices/{invoiceNumber}`;
- add `PATCH /api/finance/invoices/{invoiceNumber}` for permitted invoice edits;
- add `POST /api/finance/invoices/{invoiceNumber}/payments`;
- add `POST /api/finance/receipts/{receiptNumber}/void`;
- add document download routes by readable document number:
  - `GET /api/finance/invoices/{invoiceNumber}/document?format=pdf|xlsx|docx`
  - `GET /api/finance/receipts/{receiptNumber}/document?format=pdf|xlsx|docx`
  - `GET /api/finance/credit-notes/{creditNoteId}/document?format=pdf|xlsx|docx`
- make all finance totals branch-scoped and currency-separated by default.

### Reports

Current API:

- `GET /api/reports/executive-summary`
- `GET /api/reports/sales`
- `GET /api/reports/purchases`
- `GET /api/reports/inventory`
- `GET /api/reports/schedule`
- `GET /api/reports/appointments`
- `GET /api/reports/contacts`
- `GET /api/reports/inventory/export.csv`

Missing for the new report UI:

- `GET /api/reports/catalog`
- `POST /api/reports/preview`
- `POST /api/reports/exports`
- `GET /api/reports/exports/{jobId}`
- `GET /api/reports/exports/{jobId}/download`
- `DELETE /api/reports/exports/{jobId}`

Required behaviour:

- every report must be branch-separated: Manchester/UK, Lagos/Nigeria, Guangzhou/China;
- super admin may select all branches, but results must still be grouped by branch/currency;
- Excel downloads must use a true Office 365 `.xlsx` workbook with styled sheets, not CSV pretending to be Excel;
- exports must match the exact visible report columns and filters.

### Accounting

Current API:

- `GET /api/accounting/accounts`
- `POST /api/accounting/journals`
- `GET /api/accounting/journals`
- `GET /api/accounting/trial-balance`
- supplier and purchase-order helper routes.

Missing for the new accounting section:

- `GET /api/accounting/accounts/{code}/entries`
- `GET /api/accounting/journals/{id}`
- `POST /api/accounting/journals/adjustments`
- `POST /api/accounting/journals/{id}/reverse`
- `GET /api/accounting/reconciliation`
- `POST /api/accounting/periods/{period}/close`
- `POST /api/accounting/periods/{period}/reopen`

Required behaviour:

- credit and debit wording should be used, not “money in/out”;
- journals must be derived from invoices, payments, credit notes, purchases and approved expenses;
- accounting totals must not mix branches or currencies.

### Contacts and clients

Current contacts API still includes:

- `status` filters;
- `ownerUserId` filters;
- `GET /api/contacts/shareholders`;
- `GET /api/contacts/service-providers`;
- `ContactStatus` values such as Active/Inactive/DoNotContact/Archived.

This conflicts with the latest dashboard.

Required changes:

- client contacts should be only: name, phone, optional email, added date, hub/branch;
- no client status;
- no record owner;
- no shareholders tab;
- no service partner/provider tab;
- keep suppliers and directors if still needed;
- client contacts should be branch-scoped;
- provide contact completeness analysis:
  - percent with phone;
  - percent with email;
  - percent with both;
  - total spend;
  - patronage count;
  - referral count.

Needed client endpoints:

- `GET /api/clients?search=&page=&pageSize=&addedFrom=&addedTo=`
- `GET /api/clients/{clientId}`
- `POST /api/clients/match-check`
- `POST /api/clients`
- `PATCH /api/clients/{clientId}`
- `POST /api/clients/duplicate-reviews/{reviewId}/resolve`
- `POST /api/clients/{clientId}/merge`
- `GET /api/clients/{clientId}/history?cursor=&type=&from=&to=`
- `GET /api/clients/{clientId}/summary`
- `GET /api/clients/summary/contact-completeness`

### Purchasing

Current API:

- `POST /api/purchasing/purchases`
- `PUT /api/purchasing/purchases/{id}`
- `POST /api/purchasing/purchases/{id}/submit`
- `PATCH /api/purchasing/purchases/{id}/decision`
- `POST /api/purchasing/purchases/{id}/payouts`
- `GET /api/purchasing/purchases`
- `GET /api/purchasing/purchases/{id}`
- `POST /api/purchasing/purchases/{id}/receive`
- `GET /api/purchasing/payouts`
- `GET /api/purchasing/summary`

Status: workable but not named like the latest app.

Latest app needs simpler separated concepts:

- input purchases;
- output purchases;
- services used for transactions;
- payment state;
- branch/currency separated.

Either keep `/api/purchasing/purchases` and add clear `type` filters, or add the more explicit routes:

- `GET/POST /api/purchasing/goods`
- `GET/PATCH /api/purchasing/goods/{id}`
- `GET/POST /api/purchasing/services`
- `GET/PATCH /api/purchasing/services/{id}`
- `GET/POST /api/purchasing/payments`
- `GET/POST /api/purchasing/suppliers`
- `GET/PATCH /api/purchasing/suppliers/{id}`
- `GET /api/purchasing/summary`

### Notifications

The latest dashboard needs notification features, but no matching notification controller was found.

Add:

- `GET /api/notifications`
- `GET /api/notifications/unread-count`
- `POST /api/notifications/{id}/read`
- `POST /api/notifications/read-all`
- `GET /api/notification-preferences`
- `PATCH /api/notification-preferences`

Notifications should include:

- manifest/tracking delay;
- shipment problem;
- payment/credit note action;
- sensitive edit/approval;
- failed import/export;
- security/session alerts.

### Overview

Current API:

- `GET /api/dashboard/overview`
- `GET /api/dashboard/sales-performance`

Missing for the restored overview:

- `GET /api/dashboard/overview/shipments`
- `GET /api/dashboard/overview/manifest-warnings`
- `GET /api/dashboard/overview/finance`

Required behaviour:

- overview should be compact;
- branch-scoped by default;
- super admin can switch all branches;
- finance blocks must be permission protected.

### Imports / old Excel migration

Current API:

- `GET /api/legacy-imports/template`
- `POST /api/legacy-imports/preview`
- `POST /api/legacy-imports/{batchId}/commit`
- `GET /api/legacy-imports`
- `GET /api/legacy-imports/{batchId}`

Latest contract expects:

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

Recommended action:

- rename/migrate `legacy-imports` to `/api/imports`;
- keep old route only as temporary alias or return `410 Gone` after migration.

### Staff/admin

Current API:

- `/api/staff`
- `/api/staff/{userId}`
- `/api/staff/{userId}/status`
- `/api/staff/{userId}/suspend`
- `/api/staff/{userId}/reactivate`
- `DELETE /api/staff/{userId}`
- `PUT /api/staff/{userId}`

Latest dashboard contract expects:

- `GET/POST /api/admin/staff`
- `GET/PATCH /api/admin/staff/{id}`
- `POST /api/admin/staff/{id}/suspend`
- `POST /api/admin/staff/{id}/reactivate`
- `POST /api/admin/staff/{id}/archive`
- `POST /api/admin/staff/{id}/revoke-sessions`
- `GET /api/workforce/directory`
- `GET /api/admin/roles`
- `GET /api/admin/permissions`

Recommended action:

- move staff management under `/api/admin/staff`;
- avoid hard delete; use archive;
- add revoke sessions;
- remove leave/attendance from staff area.

## 5. API routes/features to remove or return `410 Gone`

These conflict with the current dashboard direction:

- `/api/workforce/attendance...`
- `/api/attendance/kiosk...`
- `/api/workforce/leave...`
- `/api/operations/warehouse...`
- `/api/operations/bookings...`
- `/api/legacy/operations/manifests...`
- `/api/cargo/refund`
- old `/api/customers` wallet/topup/ledger routes if not used by the new client model;
- `/api/guests` if guests/leads/enquiries are no longer part of Sales;
- contact routes for shareholders and service providers;
- contact owner and status filtering.

If they cannot be deleted immediately, they should be clearly marked deprecated and protected from new UI use.

## 6. Branch separation requirements

The API has branch controls and many branch filters, but this must be enforced everywhere:

- Manchester/UK uses GBP;
- Lagos/Nigeria uses NGN;
- Guangzhou/China uses CNY;
- ordinary staff see only their active hub;
- super admin can switch hubs or see all branches;
- all reports, purchases, sales, finance, accounting, inventory, contacts, manifests and tracking must be branch-scoped;
- all all-branch views must still group by branch and currency rather than mixing totals.

## 7. Download/export requirements

The current API has some print routes and at least one CSV export. The newest dashboard needs richer Office-compatible output.

Add standard document routes:

- invoice: PDF, XLSX, DOCX;
- receipt: PDF, XLSX, DOCX;
- quotation: PDF, XLSX, DOCX;
- credit note: PDF, XLSX, DOCX;
- manifest print: PDF only, operations-safe;
- manifest report: PDF/XLSX/DOCX with full permitted data;
- reports: XLSX as the main Excel format, plus PDF/CSV where useful.

Excel downloads must be real `.xlsx` workbooks with:

- branch/currency sheet separation;
- correct number/date formatting;
- frozen headers;
- totals;
- filters;
- Office 365 compatibility.

## 8. Priority backend work list

1. Add/fix Capium and exchange-rate integration routes or change dashboard adapters to existing currency endpoints.
2. Add invoice-number/receipt-number finance routes and document downloads.
3. Add reports catalog/preview/export job endpoints with true `.xlsx`.
4. Remove or retire attendance, leave, warehouse, old bookings, refund and legacy manifest entries.
5. Simplify contacts API to match the dashboard: no status, no owner, no shareholders/service providers.
6. Add missing overview and notification routes.
7. Expand accounting endpoints for account entries, journal detail, reversals, reconciliation and period close/reopen.
8. Rename or alias staff routes under `/api/admin/staff`.
9. Rename `legacy-imports` to `/api/imports` and support full Excel migration/reconciliation.
10. Ensure every endpoint is branch-scoped and currency-separated by default.

