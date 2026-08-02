# BiGSAM Global Logistics — Manifest and API Alignment Requirements

Last aligned: 24 July 2026  
Purpose: define the backend/API changes needed so the dashboard matches the real BiGSAM operation flow without forcing risky front-end-only workarounds.

## Implementation status — 24 July 2026

The production dashboard now consumes the canonical manifest, service-route and
pricing APIs. Manifest creation sends `serviceRouteId`; package attachment is
validated again by the backend for hub, direction and Air/Sea method. The
manifest detail screen downloads the protected operations PDF and controlled
XLSX report from `/api/documents/manifests/...` rather than printing or
constructing the authoritative document in the browser.

The active backend contract, concurrency requirements and MSC publication flow
are documented in
`BigsamGL_Api/docs/DASHBOARD_API_CONTRACT_2026-07-23.md`.

---

## 1. Core business rule

BiGSAM is a managed shipping agency with three operating hubs:

- Manchester, United Kingdom
- Lagos, Nigeria
- Guangzhou, China

BiGSAM does not operate like a shipping line moving many company-owned vessels daily. The company gathers customer shipments, prepares invoices, groups paid/checked shipments into Air or Sea loads, and works with third-party carriers such as MSC or airline/partner services.

The API must therefore treat the dashboard as a hub-based operations system:

- Each hub operates its own customers, shipments, invoices, purchases, finance, manifests and reports.
- Super admin can view and switch across hubs.
- Normal users should only see the hub they are assigned to.
- A customer shipment creates the invoice.
- A manifest is the shared shipment/load and should only contain already-created customer shipments.
- Manifest print and manifest full report are different documents.

---

## 2. Branch and access rules

### Required hubs

The backend should have these official hub records:

| Hub key | City | Country | Currency |
|---|---|---|---|
| `UK-MAN` | Manchester | United Kingdom | GBP |
| `NG-LOS` | Lagos | Nigeria | NGN |
| `CN-GZ` | Guangzhou | China | CNY |

### Access behaviour

The API should resolve the active branch from the logged-in user.

Rules:

- Super admin can choose `all`, `UK-MAN`, `NG-LOS`, or `CN-GZ`.
- Admin should normally see their own hub unless granted multi-hub access.
- Staff should only see their assigned hub.
- All list, report, search, finance and document endpoints must apply this branch scope.

### Needed endpoints

- `GET /api/branches`
- `GET /api/me`
- `GET /api/me/branch-scope`
- `PATCH /api/me/active-branch`

### Headers expected from dashboard

- `X-Active-Branch: all`
- `X-Active-Branch: UK-MAN`
- `X-Active-Branch: NG-LOS`
- `X-Active-Branch: CN-GZ`

The backend must reject `all` for users who are not allowed to see all branches.

---

## 3. Service route management

The dashboard should not permanently hardcode route and pricing logic. The API should own it.

### Route meaning

The “From” side of a shipment or manifest is always a BiGSAM hub. The destination is dynamic because BiGSAM can send onward to many places.

Examples:

- Manchester to Lagos
- Lagos to Manchester
- Guangzhou to Lagos
- Manchester to USA / Canada
- Lagos to UK / World
- China to Nigeria
- Nigeria to UK and onward to other destinations

### Required service route fields

Each route should include:

- `id`
- `serviceCode`
- `originHubId`
- `originCity`
- `originCountryCode`
- `destinationCountryCode`
- `destinationCity`
- `destinationRegion`
- `method`: `Air` or `Sea`
- `displayName`
- `estimatedTimeline`
- `isActive`
- `createdAt`
- `updatedAt`

### Needed endpoints

- `GET /api/service-routes`
- `GET /api/service-routes/{id}`
- `POST /api/service-routes`
- `PATCH /api/service-routes/{id}`
- `POST /api/service-routes/{id}/archive`

### Important validation

- A route cannot use the same hub as both origin and destination.
- Air and Sea routes must be separate records.
- UK to Lagos by Air and UK to Lagos by Sea are different service routes.
- UK to Lagos is different from Lagos to UK.

---

## 4. Shipping pricing

Shipping prices should be fetched from the API and linked to service routes.

### Required pricing categories

The API should allow these categories and allow admins/users to create more:

- UK to Nigeria — Air
- UK to Nigeria — Sea
- Nigeria to UK / World — Air
- China to Nigeria — Air
- China to Nigeria — Sea
- Pallet and container
- B2B and custom
- Logistics add-ons
- Box sizes
- Battery
- NAFDAC
- Same day delivery
- Pickup fee
- Delivery fee
- Negotiated/special item

### Required price fields

- `id`
- `serviceRouteId`
- `category`
- `name`
- `description`
- `unit`
- `amount`
- `currency`
- `branchId`
- `method`: `Air`, `Sea`, `Road`, or `Addon`
- `isActive`
- `effectiveFrom`
- `effectiveTo`
- `lastEditedBy`
- `lastEditedAt`

### Price edit confirmation rule

Users with dashboard access can edit prices, but the app must request confirmation before applying changes.

For usability:

- First price edit requires confirmation.
- If user continues editing prices, allow a 10-minute trusted edit window.
- If no price changes happen for 10 minutes, confirmation is required again.
- Every price change must be audited.

### Needed endpoints

- `GET /api/pricing`
- `GET /api/pricing/categories`
- `POST /api/pricing`
- `PATCH /api/pricing/{id}`
- `POST /api/pricing/{id}/confirm-change`
- `GET /api/pricing/audit`

---

## 5. Customer shipment creation

This is the most important operational flow.

The user should not create an invoice separately before creating a shipment. A customer shipment must automatically create the invoice.

### Required endpoint

- `POST /api/customer-shipments`

### What this endpoint must create atomically

In one safe transaction:

1. Customer contact if the customer is new.
2. Customer shipment.
3. Protected invoice number.
4. Invoice record.
5. Payment record if any payment was made.
6. Receipt PDF if payment exists.
7. Audit log.

### Invoice number rule

Invoice number format:

```text
BGL0181INV
BGL0182INV
BGL0183INV
```

Rules:

- `BGL` must stay at the start.
- `INV` must stay at the end.
- Only the middle number increases.
- Invoice number is generated by the backend only.
- Invoice number cannot be manually edited.
- One customer shipment has one invoice.
- The invoice number is also used as the shipment ID in the dashboard.

### Customer ID rule

Client/customer IDs should be simple:

```text
ID-01
ID-02
ID-03
```

Avoid `CUS-0149` style IDs in the dashboard-facing API.

### Required shipment creation fields

Required:

- Customer name
- Customer phone number
- Shipment method: `Air` or `Sea`
- Service route
- Receiver name
- Description
- Quantity/pieces
- Actual weight
- Cost/chargeable weight
- Payment status
- Amount to pay
- Amount paid
- Payment method
- Pickup or Delivery
- Destination city

Optional:

- Customer email
- Contents
- Delivery address, only if delivery
- Referral customer
- Notes
- Negotiated reason

### Customer data rules

- Customer name should be title-cased by the backend.
- Customer email is optional.
- If a name, phone, or email matches an existing client, API should return a possible match warning before creating a duplicate.
- If staff confirms a new customer despite a match, the API should record the override reason.
- New customer contact should be saved automatically from shipment creation.

### Receiver data rules

Only receiver name is required.

Receiver phone and receiver email should not be required for manifest operations. If the API keeps those fields for future use, they must be nullable.

### Payment rules

Payment status values:

- `Paid`
- `PartPaid`
- `Unpaid`

Required calculations:

- `amountToPay`
- `amountPaid`
- `amountLeft`

Examples:

- Paid: amount to pay £35, amount paid £35, amount left £0.
- Part paid: amount to pay £40, amount paid £25, amount left £15.
- Unpaid: amount to pay £40, amount paid £0, amount left £40.

### Air cargo pricing rule

Air cargo is based on:

- Actual weight
- Cost/chargeable weight

The higher/manual approved cost weight is what the customer is charged on.

Dimensions are handled manually by staff and should not be forced as required fields.

### Sea cargo pricing rule

Sea cargo is mostly based on:

- Box sizes
- Number of boxes/items
- Add-ons
- Special/negotiated item pricing

Some machine or special cargo can be negotiated separately, so the API must support `Negotiated` pricing.

### Required API fix: do not force Sea dimensions

The customer shipment API must not require length, width or height for Sea cargo creation.

Current backend review shows that one Sea pricing path can still reject a shipment with:

```text
This Sea service needs package dimensions so the API can calculate CBM.
```

That rule must be removed or made optional because BiGSAM handles Sea measurements manually before selecting the chargeable/cost basis.

Correct behaviour:

- Sea shipment can be created with box sizes/items only.
- Sea shipment can be created with negotiated/special price only.
- Length, width and height are optional helper fields, not required fields.
- If staff supplies dimensions, the API may calculate CBM for reference.
- If staff does not supply dimensions, the API should still accept the shipment when valid box/item or negotiated pricing is supplied.
- The API must not block Sea cargo just because dimensions are missing.
- Chargeable cost for Sea should come from selected price items, box counts, pallet/container prices, or negotiated amount.

Recommended backend change:

- In `CustomerShipmentsController`, remove any hard validation that requires dimensions for Sea.
- Keep the validation that says if one dimension is supplied, all three dimensions should be supplied.
- Only run CBM calculation when all three dimensions are present.
- Do not make CBM calculation part of required invoice total calculation for normal Sea cargo.

Suggested validation logic:

```text
If method is Sea:
  If pricing method is BoxSizesAndItems:
    require at least one selected active Sea price item.
    do not require dimensions.

  If pricing method is NegotiatedPrice:
    require agreed amount and reason.
    do not require dimensions.

  If dimensions are supplied:
    require length, width and height together.
    calculate CBM as extra reference only.
```

This fix is required before the dashboard relies fully on the live customer shipment API.

---

## 6. Manifest model

A manifest is the shared shipment/load. It is not an invoice form.

The manifest should be created first as a shipment record, then already-invoiced customer shipments are attached into it.

### Manifest header fields

Required:

- `id`
- `manifestNumber`
- `shipmentName`
- `shipmentBookingId` or carrier/company reference
- `manifestDate`
- `method`: `Air` or `Sea`
- `originHubId`
- `originCity`
- `originCountryCode`
- `destinationCity`
- `destinationCountryCode`
- `routeCode`
- `routeName`
- `createdBy`
- `createdAt`
- `rowVersion`

Optional:

- `carrierName`
- `carrierReference`
- `trackingProvider`
- `containerOrFlightNumber`
- `vesselName`
- `voyageNumber`
- `notes`

### Manifest must not have status

Do not add statuses like `Draft`, `Open`, `Closed`, or `Completed` unless there is a specific backend need. The user wants manifest to be saveable and editable, not status-managed.

### Manifest line fields

Each manifest line represents one already-created customer shipment.

Required:

- `id`
- `manifestId`
- `customerShipmentId`
- `invoiceId`
- `invoiceNumber`
- `customerId`
- `customerName`
- `customerPhone`
- `senderName`
- `receiverName`
- `description`
- `quantity`
- `actualWeightKg`
- `costWeightKg`
- `amount`
- `currency`
- `paymentMethod`
- `handoverMethod`: `Pickup` or `Delivery`
- `destinationCity`
- `addedAt`
- `addedBy`
- `rowVersion`

Optional:

- `customerEmail`
- `contents`
- `deliveryAddress`
- `chargeBasis`
- `negotiationReference`
- `notes`

### Handover wording

Use these labels everywhere:

- `Pickup`
- `Delivery`

Do not use:

- `Collection`
- `Send out`
- `Sent out`

If the domain still uses older enum names internally, the API response should still return dashboard-friendly labels.

---

## 7. Manifest separation rules

The API must prevent manifest mix-ups.

### Required validation

- Air customer shipments cannot be added to a Sea manifest.
- Sea customer shipments cannot be added to an Air manifest.
- UK to Lagos shipments cannot be added to Lagos to UK manifest.
- Manchester to Lagos by Air cannot be added to Manchester to Lagos by Sea.
- Guangzhou to Lagos cannot be mixed with Manchester to Lagos.
- A customer shipment already attached to a manifest cannot be silently attached to another.

### Reassignment rule

If staff wants to move a customer shipment from one manifest to another:

- Require confirmation.
- Require reason.
- Require row version / concurrency check.
- Confirm the target manifest has the same Air/Sea method.
- Confirm route compatibility.
- Record audit log.

Needed endpoint:

- `POST /api/operations/manifests/{manifestId}/reassign-line`

---

## 8. Manifest endpoints

### Required manifest endpoints

- `GET /api/operations/manifests`
- `POST /api/operations/manifests`
- `GET /api/operations/manifests/{manifestId}`
- `PATCH /api/operations/manifests/{manifestId}`
- `DELETE /api/operations/manifests/{manifestId}`
- `GET /api/operations/manifests/summary`
- `GET /api/operations/manifests/invoice-lookup?invoiceNumber=BGL0181INV`

### Required manifest line endpoints

- `POST /api/operations/manifests/{manifestId}/lines`
- `GET /api/operations/manifests/{manifestId}/lines/{lineId}`
- `PATCH /api/operations/manifests/{manifestId}/lines/{lineId}`
- `DELETE /api/operations/manifests/{manifestId}/lines/{lineId}`
- `POST /api/operations/manifests/{manifestId}/reassign-line`

### Carrier/tracking endpoint

- `PUT /api/operations/manifests/{manifestId}/carrier-connection`

This should allow staff to add/update:

- shipment company name
- carrier reference
- tracking provider
- container number
- bill of lading number
- flight number
- vessel/voyage where needed

---

## 9. Manifest print and full report documents

Manifest print and manifest full report must be separate because they serve different users.

### Operations print copy

Endpoint:

- `GET /api/operations/manifests/{manifestId}/print`

Purpose:

- Clean warehouse/operations handover copy.

Must include:

- BiGSAM logo
- BiGSAM company name
- Issuing hub address
- Manifest number
- Shipment ID
- Shipment date
- Route
- Air or Sea
- Shipping company/reference if available
- Invoice number
- Customer name
- Sender name
- Receiver name
- Quantity
- Actual kg
- Pickup/Delivery
- Destination city
- Delivery address only if delivery

Must hide:

- Contents
- Cost weight
- Customer payment
- Invoice amount
- Internal commercial notes

### Full manifest report

Endpoint:

- `GET /api/operations/manifests/{manifestId}/report?format=pdf`
- `GET /api/operations/manifests/{manifestId}/report?format=xlsx`
- `GET /api/operations/manifests/{manifestId}/report?format=csv`

Purpose:

- Admin/accounting/internal report.

Must include:

- All print fields
- Contents
- Cost weight
- Amount
- Currency
- Payment method
- Charge basis
- Negotiation reference
- Internal notes
- Added by
- Added date

### Document requirements

All generated PDFs should include:

- Company logo as watermark
- Company logo in header
- Company address
- Issuing hub details
- Document number
- Generated date/time
- Page number
- Clear table layout

Excel exports should use a real workbook layout, not a raw data dump. Columns should align with the dashboard tables and have proper headers, widths and currency/number formatting.

---

## 10. MSC tracking integration

The dashboard should allow staff to enter MSC container number or bill of lading number and fetch movement inside BiGSAM, without forcing staff to open MSC manually.

### Required endpoints

- `POST /api/tracking/providers/msc/lookup`
- `POST /api/tracking/providers/msc/sync`
- `GET /api/operations/manifests/{manifestId}/tracking`
- `PATCH /api/operations/manifests/{manifestId}/client-tracking-update`

### MSC input fields

- `trackingType`: `ContainerNumber` or `BillOfLading`
- `trackingNumber`
- `manifestId`

### MSC returned data needed

- Container number
- Bill of lading number, if available
- Container type
- Shipped from
- Port of load
- Port of discharge
- Shipped to
- Latest move
- Current location
- Estimated arrival
- Vessel
- Voyage
- Events timeline:
  - date
  - location
  - description
  - equipment status
  - facility name

### BiGSAM customer-facing tracking rule

Customers should not directly depend on MSC tracking.

Staff should use MSC movement as a source, then control the BiGSAM-facing update shown to customers.

Required fields:

- `internalProviderStatus`
- `internalProviderEvents`
- `customerVisibleStatus`
- `customerVisibleMessage`
- `showToCustomer`
- `lastSyncedAt`
- `lastEditedBy`

---

## 11. Global search requirements

Global search must help staff answer customer calls quickly.

### Required endpoint

- `GET /api/search?q=0181`

### Search should support

- Full invoice number: `BGL0181INV`
- Middle invoice digits: `0181`
- Customer name
- Customer phone number
- Manifest number
- Shipment ID
- Container number
- MSC tracking number
- Bill of lading number
- Carrier reference

### Search result should return

- Result type: invoice, customer, shipment, manifest, receipt, tracking
- Display title
- Short description
- Hub
- Route
- Payment state
- Manifest/shipment link if available
- Tracking summary if available
- Dashboard route/link target

---

## 12. Contacts and customers

Client contacts should remain simple.

### Client contact fields

- `id`
- `clientNumber`, displayed as `ID-01`, `ID-02`, etc.
- `name`
- `phone`
- `email`, optional
- `hubId`
- `addedDate`
- `totalSpend`
- `patronageCount`
- `referralCount`

### Remove from contact API/dashboard

- Customer status
- Dormant/active customer state
- Record owner
- Shareholder contact type
- Service partner contact type

### Needed endpoints

- `GET /api/contacts/clients`
- `POST /api/contacts/clients`
- `PATCH /api/contacts/clients/{id}`
- `GET /api/contacts/clients/{id}`
- `GET /api/contacts/clients/{id}/history`
- `GET /api/contacts/clients/analytics`

### Analytics needed

- Percentage of clients with phone numbers
- Percentage of clients with email addresses
- Clients by hub
- Total spend by client
- Patronage count by client
- Referral count by client

---

## 13. Finance and accounting

Finance should track all inflow and outflow per branch.

Use:

- Credit
- Debit

Do not use:

- Money in
- Money out
- Refund

### Credit note rule

BiGSAM does not run refunds in the normal flow. The company issues credit notes.

If a customer has available credit:

- New shipment creation should alert staff.
- Staff can apply credit to the new shipment invoice.
- The credit note balance should reduce.
- The transaction must be auditable.

### Needed finance endpoints

- `GET /api/finance/summary`
- `GET /api/finance/ledger`
- `GET /api/finance/credits`
- `POST /api/finance/credit-notes`
- `POST /api/finance/credit-notes/{id}/apply`
- `GET /api/finance/receipts`
- `GET /api/finance/invoices`
- `GET /api/finance/purchases`

### Needed accounting endpoints

- `GET /api/accounting/summary`
- `GET /api/accounting/ledger`
- `GET /api/accounting/reconciliation`
- `GET /api/accounting/audit`
- `GET /api/accounting/export`

### Branch separation

Reports, finance totals, purchases, sales, credit notes and receipts must be calculated per hub.

Super admin can aggregate all hubs, but regular users should not see other hubs.

---

## 14. Receipts, invoices and document downloads

Documents must not route to blank pages. The API should return a real PDF stream or a signed file URL.

### Required document endpoints

- `GET /api/documents/invoices/{invoiceId}/pdf`
- `GET /api/documents/receipts/{receiptId}/pdf`
- `GET /api/documents/credit-notes/{creditNoteId}/pdf`
- `GET /api/documents/manifests/{manifestId}/print`
- `GET /api/documents/manifests/{manifestId}/report`

### Receipt PDF requirements

Receipts should include:

- BiGSAM logo
- Watermark logo, large but very light
- Company name
- Issuing hub address
- Receipt number
- Invoice number
- Customer name
- Payment date
- Payment method
- Amount paid
- Invoice total
- Balance left
- Currency
- Staff/user who recorded payment

### Invoice PDF requirements

Invoices should include:

- BiGSAM logo
- Watermark logo
- Company name
- Company address
- Bank details by currency/hub
- Invoice number
- Shipment ID
- Customer name
- Customer phone
- Optional customer email
- Route
- Shipment method
- Description
- Contents if provided
- Quantity
- Rate
- VAT if applicable
- Total
- Amount paid
- Balance due
- Credit note applied, if any

---

## 15. Audit, safety and data protection

Sensitive edits need caution and audit trails.

### Require confirmation for

- Price changes
- Manifest line reassignment
- Removing a manifest line
- Editing invoice payment amount
- Applying credit note
- Changing carrier/tracking details
- Changing branch-sensitive finance data

### Audit log should capture

- User ID
- User name
- Hub
- Entity type
- Entity ID
- Old value
- New value
- Reason
- Created date/time
- IP/device metadata where available

### Concurrency

All update/delete operations should use row version or ETag checks so two staff members do not overwrite each other silently.

---

## 16. API cleanup required

The API should avoid having two competing manifest controllers/contracts.

Preferred route:

```text
/api/operations/manifests
```

Legacy route should not be used by the dashboard:

```text
/api/legacy/operations/manifests
```

If legacy code is kept temporarily:

- Mark it internal/deprecated.
- Do not expose it to the dashboard.
- Do not let it create invoices from manifest entry creation.

The active manifest API should follow the rule:

```text
Customer shipment creates invoice.
Manifest only groups already-invoiced customer shipments.
```

---

## 17. Frontend/API alignment checklist

The frontend should be updated only after the API supports these points.

### Dashboard should fetch from API

- Branches
- Active branch
- Service routes
- Shipping prices
- Customer shipments
- Manifests
- Manifest lines
- Tracking updates
- Finance summaries
- Accounting summaries
- Documents

### Dashboard should stop hardcoding long-term

- Route categories
- Pricing categories
- Branch currency calculations
- Manifest eligible shipment logic
- MSC tracking movement data
- Financial totals

Temporary local data can remain for development only, but production must use API data.

---

## 18. Recommended implementation order

To avoid breaking the app, implement in this order:

1. Branch scope and active branch rules.
2. Service route API.
3. Pricing API.
4. Customer shipment creation with automatic invoice.
5. Manifest API cleanup using `/api/operations/manifests`.
6. Manifest line attach/edit/delete/reassign.
7. Manifest print and full report documents.
8. Receipt and invoice PDF document endpoints.
9. Global search across invoice digits, manifest and tracking.
10. MSC tracking provider integration.
11. Finance and accounting branch-separated calculations.
12. Contact/customer cleanup and analytics.
13. Final frontend switch from local data to API data.

---

## 19. Final success criteria

The implementation is correct when:

- A staff member creates a customer shipment once, and the invoice is created automatically.
- Staff can create an empty manifest for a route/method/date.
- Staff can attach only matching already-invoiced shipments to that manifest.
- Air and Sea never mix.
- UK to Lagos and Lagos to UK never mix.
- Receiver only requires name.
- Manifest print hides payment, contents and cost.
- Manifest full report includes all details.
- Global search finds `BGL0181INV` by searching `0181`.
- Super admin can switch hubs.
- Regular staff cannot view another hub’s data.
- Finance and reports are separated by hub.
- Credit notes reduce future shipment balances.
- MSC tracking can be fetched internally and converted into BiGSAM-controlled customer updates.
- All generated PDFs include the BiGSAM logo, correct company details and proper formatting.
