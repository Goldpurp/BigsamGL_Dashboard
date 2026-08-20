# Backend API requests for the dashboard

Reviewed against the **BigsamGL Control Centre backend integration contract dated 16 July 2026**. The dashboard continues to use mock records until the API is connected. Existing API calculations, permissions, invoice numbers, currency, and audit rules remain the source of truth.

## Already available — do not rebuild

- Invoice-based manifest lookup: `GET /api/operations/manifests/invoice-lookup?invoiceNumber=`.
- Manifest create, list, detail, edit, print, email, and cancel routes under `/api/operations/manifests`.
- Finance transaction register: `GET /api/finance/transactions`.
- Air/sea cargo planning through `/api/operations/shipment-movements` and `/api/operations/shipment-allocations`.
- Server-generated invoice numbers, manifest numbers, financial totals, currencies, and audit history.

## Required API changes

### 1. Remove manifest status from the day-to-day manifest model

The current contract exposes `Issued` and `Cancelled`. The required dashboard model has no manifest status, publish step, approval step, or locked state. A saved manifest must remain editable, with every edit retained in audit history.

Request:

- Remove `status` from manifest list/detail responses and remove the `status` filter from the simple manifest register.
- Do not require issue, publish, approval, or cancellation actions for the simple manifest.
- Keep server-side audit history and API-generated, non-enumerable `BGL{12 random digits}MNF` numbering.
- If the backend must retain an internal archive flag, do not expose it as a normal manifest workflow status.

### 2. Add manifest date and date grouping

The contract currently supplies audit timestamps but no staff-controlled business date for the manifest.

Request:

- Add required `manifestDate` as an ISO date (`YYYY-MM-DD`) to create, update, list, detail, print, email, and export responses.
- Add list filters `from`, `to`, and sorting by `manifestDate desc, createdAt desc`.
- Support grouping in the response or guarantee stable date sorting so the dashboard can group records by day.
- Render the date in the selected branch timezone while retaining UTC audit timestamps separately.

### 3. Add delivery city as a separate field

The current request has only `deliveryAddress`. City must be searchable and reportable without parsing free text.

Request:

- Add required `deliveryCity` to invoice lookup, manifest create/update, list/detail, print, email, and exports.
- Add `city` as a manifest list filter and include it in manifest search.
- Keep `deliveryAddress` as the full address or hub-pickup description.

### 4. Add air/sea method to simple manifests

The simple manifest request does not currently include its logistics method.

Request:

- Add required `transportMode: "Air" | "Sea"` to manifest create/update/list/detail/print/email responses.
- Auto-fill it from the linked active shipment allocation when available, but allow authorised staff to select it when allocation is not yet confirmed.
- Add a `transportMode` list filter and return separate air and sea counts for the register.
- Do not add `Road` to this simple freight-manifest choice.

### 5. Make actual, volumetric, and cost weight auditable

The current simple manifest stores `actualWeightKg` and `carryWeightKg`. This does not explain why a higher weight was charged.

Request:

- Keep `actualWeightKg`.
- Rename or alias `carryWeightKg` as `chargeableWeightKg` (shown as **Cost weight** in the dashboard).
- Add optional `volumetricWeightKg` and `chargeableWeightBasis: "Actual" | "Volumetric" | "ManualOverride"`.
- When dimensions are available, calculate volumetric and chargeable weight in the API using the effective route/rate rule.
- If staff overrides the calculated cost weight, require an `overrideReason` and permission, and write both old and new values to audit history.
- Reject a cost weight below actual weight unless a documented business rule explicitly permits it.

### 6. Separate finance transactions by air and sea

`GET /api/finance/transactions` currently filters by type, method, status, branch, currency, date, counterparty, and reference. It does not return or filter by freight method.

Request:

- Add `freightMode: "Air" | "Sea" | "Other"` to every transaction row.
- Derive customer money-in records from the invoice's active cargo allocation/movement.
- Allow company money-out records to link to an optional `shipmentMovementId`, `cargoAllocationId`, or `transportMode` so airline, sea-carrier, handling, and partner costs are classified correctly.
- Add `freightMode` as a server filter to `/api/finance/transactions` and relevant finance reports/exports.
- Add currency-separated summary counts and amounts by `freightMode` and `direction`; never combine different currencies.
- Preserve the value used at posting time so changing a cargo allocation later does not silently rewrite historical financial reporting. A controlled reclassification must create an audited change.

Suggested transaction fields:

```json
{
  "freightMode": "Sea",
  "shipmentMovementId": "uuid-or-null",
  "cargoAllocationId": "uuid-or-null",
  "freightClassificationSource": "InvoiceAllocation",
  "freightClassifiedAt": "2026-07-16T12:00:00Z"
}
```

### 7. Add API summaries for date-grouped manifests

Client-side counting is safe only for the temporary mock data. Production lists are paginated, so the dashboard cannot calculate full air/sea or date totals from one page.

Request either:

- summary fields on `GET /api/operations/manifests`, or
- `GET /api/operations/manifests/summary?from=&to=&transportMode=&city=`.

Minimum response:

```json
{
  "total": 240,
  "air": 146,
  "sea": 94,
  "dateGroups": 31
}
```

### 8. Keep route directions as separate manifest records

United Kingdom to Nigeria, Nigeria to United Kingdom, China to Nigeria, and every other direction must be independently searchable. Air and Sea are then separate inside each route direction.

Request:

- Add required `originCountry`, `originCity`, `destinationCountry`, and `destinationCity` fields.
- Add `originCountry`, `destinationCountry`, and exact route filters to the manifest list and summary endpoints.
- Reject an update that changes a manifest to the same origin and destination.
- Keep an unfiltered “all manifests” response so the full network remains visible in one register.

### 9. Treat each manifest as the shipment

The manifest is no longer a package record waiting to be assigned to a separate shipment. One manifest represents one Air or Sea shipment, and customers are added to its invoice/package list afterwards.

Request:

- Add required, globally unique `shipmentName` and optional `carrierReference` fields to manifest create, update, detail, search and export models.
- Use `shipmentName` as the customer-facing shipment ID and manifest title. Keep any internal database ID out of editable screens.
- Allow a shipment manifest to be created with an empty `lineItems` array, then add invoiced customers through atomic line operations.
- After creation, the standard manifest edit operation must update only `shipmentName` and `carrierReference`. Air/Sea, route, date and customer lines must remain unchanged by that operation.
- Reject a duplicate shipment name or carrier reference and return the matching shipment so staff can open it instead.
- Require a confirmation request and concurrency/version token when either identifier changes.
- Carrier references may remain attached to the shipment record for tracking and reports, but the dashboard does not need a separate editable airway-bill/load-number field.

### 10. Support multiple editable customer-package lines

One manifest can contain several customer packages, but every line must remain independently editable.

Request:

- Return a stable package-line ID for each manifest item.
- Add required `senderName` and `handoverMethod: "Pickup" | "Delivery"` to each line.
- Keep the invoice owner/customer separate from the sender. Receiver name is not required on this operations manifest.
- Provide add-line, update-line, and remove-line endpoints or equivalent atomic manifest update operations.
- Allow the final customer line to be removed without deleting the shipment manifest. The empty shipment must remain available for another invoiced customer to be added later.
- Record old and new values, actor, time, reason, and correlation ID for every line removal or edit.
- Provide a single-line detail/update operation so the editor can open one client and invoice at a time. Do not require a package-switch dropdown inside the edit form.

### 11. Provide a privacy-safe print view and a complete report export

The printed operations manifest must exclude contents, cost/chargeable weight, amount, currency, and payment method. Authorised report downloads must include those fields.

Request:

- Make the manifest print endpoint return an operations-safe template that omits the commercial/private columns.
- Keep full fields in permission-protected Excel, CSV, Word, JSON, and PDF report exports.
- Enforce the projection in the API/template layer; do not rely only on browser CSS to hide private data.
- Audit full report downloads and require the appropriate finance/report permission.

### 12. Add pickup booking endpoints under Schedule

The Schedule pickup page arranges collection from a person’s address. That person may be a saved client or a new contact for this pickup only. It must not create or edit an invoice or shipment manifest.

Request:

- Add list, detail, create, update, cancel and delete/archive endpoints for pickup bookings.
- Make `clientId` optional. When present, validate it; when absent, keep the typed contact details on the pickup booking without silently creating a client profile.
- Required fields: name, phone, email, full pickup address, city, `goodsType: "Fragile" | "NonFragile"`, contents, pickup date, pickup time, branch, price, currency, payment method, payment status and pickup status.
- Optional fields: item/access note and assigned driver or collection team.
- Support name, phone and email suggestions against saved contacts without blocking a genuinely new person.
- Support filters for branch, city, date range, saved client, payment status and pickup status.
- Record all changes in the audit history. Cancelling must keep the pickup with a `Cancelled` state. Deleting must remove it from the active list through a soft-delete/archive operation while preserving its audit record and the user who deleted it.
- Prevent an accidental duplicate for the same normalised phone/email, date and pickup time, or return a clear matching-booking warning.
- Use `/api/schedule/pickups` routes and permission checks. `/api/operations/pickups` should redirect or be retired so two pickup registers cannot diverge.

### 13. Create a protected invoice atomically with each manifest package

Adding a customer package to a manifest is a new paid shipment sale. Existing invoices cannot be selected or reused.

Request:

- Provide one atomic server operation that validates or creates the customer, generates a unique protected `BGL{12 random digits}INV`, creates one sales invoice, creates any initial payment transaction and receipt, and optionally adds the matching manifest line.
- Make the invoice number server-generated, globally unique, monotonic and impossible to update through any invoice or manifest endpoint.
- Keep the required package description and quantity aligned between the invoice line and manifest package line. Contents are a separate optional field and must not block creation.
- Set the issue date/time from the server clock. This workflow has no payment terms and is always paid at creation.
- Require a payment reference for card and bank transfer; generate the cash reference on the server.
- Accept an optional `referredByCustomerId` only when it points to an existing, different customer. Award loyalty points once, idempotently, after the paid transaction succeeds.
- Return a structured duplicate suggestion when the typed name, phone or optional email matches an existing customer. Require an explicit client choice or a documented override reason before creating a new profile.
- Roll back every related record if any part fails. A package must never exist without its invoice and receipt, and an invoice must never be consumed without its package.

### 14. Add manifest-centred third-party tracking

The Tracking page lists every Air and Sea manifest shipment, then opens its partner-carrier record. MSC is the first live provider; other carriers can be added later.

Request:

- Add a manifest tracking summary endpoint returning shipment name, manifest number, carrier reference, method, route, shipping company, external tracking number, status, last known place, expected date and last carrier check.
- Link one manifest shipment to one tracking record without exposing carrier credentials to the browser.
- Allow unconnected manifests to remain visible and clearly marked until a shipping company/booking connection is added.
- Fetch provider events on the server, preserve the raw provider event ID for idempotency, and keep the fetched result as an internal draft until staff reviews it.
- Use the API project's manifest-owned MSC flow: `PUT /api/operations/tracking/{manifestId}/connection` followed by `POST /api/operations/tracking/{manifestId}/sync`.
- The MSC sync response should be mapped into the dashboard with carrier name, reference type, latest status, location, event time, ETA and route events from the draft provider events.
- Publish confirmed updates to every linked customer only after the existing caution/confirmation flow. Keep unpublished drafts internal.
- Add provider adapters behind one stable interface so MSC can be followed by airline and other sea-carrier services without changing the manifest model.
- Do not expose MSC credentials, raw secrets or browser-side scraping. Use MSC Integration Suite/developer access or an approved licensed tracking API from the backend.

### 15. Expand customer shipment details without overloading inventory

Request:

- Add required `packageDescription`, optional `contents`, `goodsType: "Fragile" | "NonFragile"`, quantity/pieces, pricing method, price, currency, city, handover method (`Pickup` or `Delivery`) and payment method.
- Add repeatable box quantities by controlled size code, for example `{ "size": "Large", "quantity": 2 }` and `{ "size": "Small", "quantity": 1 }`.
- Require actual weight and final cost weight only for standard Air pricing. Dimensioning is checked manually outside the dashboard; staff enter the higher final cost weight. Reject a cost weight below actual weight and reject zero or negative quantities.
- Keep the branch currency server-derived and price changes audited.
- Keep `packageDescription` and `contents` separate in API labels, reports and exports. The description identifies the outer package or packing; contents record what is inside when the customer supplies it.

### 16. Support contact creation for every contact group

Request:

- Add permission-protected creation endpoints for clients, suppliers, directors, shareholders, carriers and partner agencies.
- Run normalised name, phone and email matching before creating any contact and return the matching record as a suggestion.
- Keep governance contact creation under the governance permission; general contact permission must not expose private ownership records.
- Create supplier contacts with company, contact person, phone, email, branch, supplier type and currency. Purchase terms can be set separately during purchasing.

### 17. Use the invoice number as the customer shipment ID

The dashboard no longer creates a separate internal booking number. One protected sales invoice represents one customer shipment.

The UI must not expose a separate “Create invoice” action. Staff start a shipment once; that atomic request creates the shipment, protected invoice and any payment receipt together. The invoice pages are for viewing, editing allowed fields, printing, downloading and payment follow-up only.

Request:

- Use the protected invoice number (`BGL####INV`) as the customer shipment ID.
- Keep the client ID only for the contact/profile relationship.
- Accept required customer name and phone with the shipment request. Customer email is optional: accept and store it when supplied, but never reject a shipment because it is empty. Return matching customer suggestions for name, phone and any supplied email.
- When no checked match exists, create the customer contact and shipment atomically. If any invoice, payment or shipment check fails, roll back the new contact too.
- Generate the short customer number as `ID-01`, `ID-02`, and so on. The server owns the next number and must prevent reuse under concurrency.
- Normalise customer and receiver names so the first letter of every name part is capitalised before storage, while keeping the original audit input available if required.
- Store only the receiver name separately from the customer contact because the receiver may be another person. Receiver phone and email are not required for shipment creation.
- Accept `pricingMethod` as `Weight`, `BoxSizesAndItems` or `NegotiatedPrice`.
- Require the user to choose `Air` or `Sea` before pricing details are accepted.
- Derive the origin hub, origin city, origin country, issuer branch and currency from the authenticated staff profile. For users assigned to multiple branches, require a specific active branch context before creation.
- Accept free destination country and destination city/state fields. Do not restrict customer shipments to a fixed route list: Manchester, Lagos and Guangzhou hubs must be able to send onward to any serviceable country or region.
- Store the resulting route as structured origin/destination fields as well as a display label. Reject a destination that is the same as the selected origin hub.
- For Air cargo using `Weight`, require actual weight and final cost weight. Do not accept package dimensions from this dashboard; dimensioning is checked manually and staff enter whichever cost weight is higher. Reject a cost weight below actual weight.
- For Sea cargo using `BoxSizesAndItems`, require at least one controlled box-size quantity and keep the package description and piece count as the item record. Contents remain optional.
- For machines, oversized goods and other special cases, allow `NegotiatedPrice` with a required approval/audit note instead of forcing Air or Sea standard measurements.
- Create the customer shipment, invoice, first payment transaction and receipt in one database transaction.
- Accept customer shipment payment state as `Paid`, `Partial` or `Unpaid`.
- Return `amountToPay`, `amountPaid` and `amountLeft` in the invoice currency.
- For `Paid`, require `amountPaid === amountToPay` and `amountLeft === 0`.
- For `Unpaid`, require `amountPaid === 0` and `amountLeft === amountToPay`.
- For `Partial`, require `0 < amountPaid < amountToPay` and create a receipt for the amount paid.
- Require an approved bank or card reference for every non-cash amount received.
- Keep payment state separate from goods movement: `New`, `AtHub`, `ReadyToSend`, `OnTheWay`, `Delivered` or `Cancelled`.
- Return recent customer shipment changes and manifest warnings for the Overview page.
- Manifest warnings should include a missing shipping company, missing carrier connection, missing movement date and any unresolved package problem.

### 18. Add controlled invoice editing

Request:

- Add a permission-protected invoice update endpoint with an optimistic version token.
- Keep invoice number, customer ID, issuer branch and currency immutable.
- Allow customer display name, customer phone, due date and customer note to be corrected with a required edit reason.
- Allow descriptions, quantities, units, rates, VAT and the calculated total to change only while no payment, receipt, refund or cargo financial posting exists.
- Once money has been recorded, keep all invoice lines and totals locked. Corrections must use a credit note, payment adjustment or reversal workflow instead of rewriting history.
- Recalculate totals on the server and reject browser-supplied totals that do not match the checked invoice lines.
- Write the old value, new value, actor, time, reason, request ID and invoice version to immutable change history.
- Update the linked customer shipment summary atomically when an unpaid invoice line or total is corrected.

### 19. Add an editable shipping price catalogue

The mock dashboard now includes the prices published on the former BiGSAM website for UK-to-Nigeria Air and Sea cargo, Nigeria-to-UK/World Air cargo, small shipments, pallets, shared containers and vehicles. Staff can also create completely new category lists for routes or services that are added later.

Request:

- Add permission-protected create, list, update, activate and deactivate endpoints for shipping price items.
- Store category and group as managed text values rather than fixed frontend enums. A new category must become available to every authorised user after its first item is created.
- Support `priceKind` as `Fixed`, `From`, `Range` or `CustomQuote`. `CustomQuote` must not require a numeric price; `Range` must require an upper price greater than or equal to its starting price.
- Store name, unique short code, route/service area, transport method, branch, currency, charging unit, description, optional handling fee, optional minimum charge, dispatch schedule and delivery time.
- Mark migrated public rates with `source: "PublishedWebsite"` and staff-created rates with `source: "Staff"`. The source label must not grant trust or bypass approval checks.
- Treat branch and currency as checked server fields. Manchester defaults to GBP, Lagos to NGN and Guangzhou to CNY, but an authorised user may select an approved alternative currency for an international price.
- Prevent duplicate normalised codes globally. Return a matching-price suggestion when a normalised name already exists for the same branch.
- Require a version token and edit reason when changing an active price. Keep the old value, new value, actor, timestamp and request ID in immutable history.
- Deactivation must be a soft state change. Existing invoices and quotations must keep the exact price snapshot they used even after the catalogue item changes.
- Return category counts and filterable fields for category, group, branch, method, status, source and free-text route search.

## Proposed manifest request

```json
{
  "shipmentName": "BG-AIR-290",
  "carrierReference": "AIRLINE-REF-90812",
  "manifestDate": "2026-07-16",
  "transportMode": "Air",
  "originCountry": "United Kingdom",
  "originCity": "Manchester",
  "destinationCountry": "Nigeria",
  "destinationCity": "Lagos",
  "shippingCompany": null,
  "lineItems": []
}
```

The server must enforce unique shipment names, invoice numbers and carrier references. Currency, customer ID, invoice ID, staff identity, version and audit timestamps must continue to be derived and controlled by the API when customer lines are added.

## Integration note

The local OpenAPI endpoint at `http://127.0.0.1:5120/swagger/v1/swagger.json` was not reachable during this dashboard update. Regenerate and compare the TypeScript API client when the backend is running; Swagger remains the final authority for exact nullability and enum names.
