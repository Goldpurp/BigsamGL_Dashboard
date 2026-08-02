# Dashboard handoff: shipment, invoice, and route manifests

Last aligned: 28 July 2026

The backend now treats a customer shipment, its sales invoice, and its initial
manifest placement as one operation. The dashboard must not recreate the old
shipment-first or attach-later flow.

## Screen flow

1. Operations creates a dated manifest for an API-managed country-to-country
   route and Air/Sea method.
2. Sales or Operations starts a customer shipment.
3. The selected pricing service filters manifests by origin country,
   destination country, Air/Sea method, and date. Delivery city and pricing
   route ID are not manifest keys.

The route selector follows the same rule: a route is country-to-country
(`United Kingdom → Nigeria`, never `Manchester → Lagos`). Manchester, Lagos and
Guangzhou identify operating hubs. Destination city/state, delivery address and
any location-specific price zone are selected after the country route.
4. The user selects a dated manifest, reviews price, discount, and initial
   payment, then saves once.
5. The API generates `BGL########INV`, creates the invoice and shipment, and
   adds the shipment to the selected manifest atomically.
6. The dashboard uses that same invoice number everywhere as the shipment
   identifier.

## Client contract

### Manifests

Load managed routes:

```http
GET /api/service-routes?page=1&pageSize=100&isActive=true
```

Create:

```http
POST /api/operations/manifests
Idempotency-Key: <uuid>
```

Required fields are `shipmentName`, `manifestDate`, `method`, `destination`,
and `serviceRouteId`. `bookingReference`, `containerNumber`, and `clearedDate`
are optional and editable later.

List:

```http
GET /api/operations/manifests?includeLines=true&page=1&pageSize=25
```

The UI sorts and filters the returned page by date and renders:

- separate Air and Sea sections;
- one country-to-country route lane at a time;
- dates newest first;
- optional from/to dates;
- customer, invoice, manifest, and container/load search.

### Create a customer shipment

```http
POST /api/customer-shipments
Idempotency-Key: <uuid>
```

`manifestId` is required. `customerNote` does not exist.

The request includes customer/receiver details, Air or Sea method, destination,
managed pricing snapshot, discount, invoice lines, initial payment, optional
credit/referral data, and the chosen manifest.

Payment rules:

- Cash, Card, and Bank transfer are supported.
- `amountPaid = 0` produces `Unpaid`.
- `0 < amountPaid < total` produces `Partial`.
- `amountPaid = total` produces `Paid`.
- payment reference is optional.

Successful new records return:

```json
{
  "shipmentNumber": "BGL00000042INV",
  "invoiceNumber": "BGL00000042INV",
  "hasInvoice": true,
  "movementState": "AssignedToManifest"
}
```

Use `invoiceNumber` as the route parameter, table reference, search value,
document reference, and public tracking reference. `shipmentNumber` is a
temporary compatibility property and is identical for new records.

### Edit a customer shipment

```http
PATCH /api/customer-shipments/{invoiceNumber}
If-Match: "<rowVersion>"
```

Receiver, destination, handover, goods type, description, contents, and piece
count can be edited with a reason. The invoice number is immutable.

Manifest correction is a separate audited action:

- remove: `DELETE /api/operations/manifests/{manifestId}/lines/{lineId}?reason=`
- restore: `POST /api/operations/manifests/{manifestId}/lines` with
  `invoiceNumber`
- move: `POST /api/operations/manifests/{targetManifestId}/reassign-line` with
  `invoiceNumber`, `confirm: true`, and `reason`

Only an unassigned invoiced shipment on the same route and Air/Sea method is
eligible.

### Convert an accepted quotation

```http
POST /api/sales/quotations/{quotationId}/convert-to-invoice
If-Match: "<quotationRowVersion>"
Idempotency-Key: <uuid>
```

```json
{
  "manifestId": "<matching-manifest-id>",
  "preferredPaymentMethod": "BankTransfer"
}
```

The quotation drawer must show a dated manifest with the same origin country,
destination country and Air/Sea method before enabling conversion. City-level
pricing differences do not create separate manifests. Success returns
`invoiceNumber` and `shipmentId`; there is no second shipment number.

## UI wording to keep

- “Invoice / shipment number”
- “Choose a dated country-route manifest”
- “Container / flight number — optional”
- “New shipments enter the selected manifest immediately”
- “Remove or move with an audit reason”

Do not show:

- “Create invoice” on an already-created shipment;
- “Invoice not issued” for a new shipment;
- “Attach later” during shipment creation;
- customer note;
- a separately generated `BGL…SHP` number.

## Error handling

Keep the drawer open and show the backend `detail` message for:

- `MANIFEST_REQUIRED`
- `MANIFEST_NOT_FOUND`
- `MANIFEST_METHOD_MISMATCH`
- `MANIFEST_ROUTE_MISMATCH`
- `MANIFEST_SERVICE_ROUTE_MISMATCH`
- `CLIENT_MATCH_FOUND`
- `PAYMENT_STATE_MISMATCH`
- `ROW_VERSION_MISMATCH`

Never retry a command with a new idempotency key automatically after an unknown
network result. Refresh the affected record first.

## Documents

- invoice: `/api/finance/invoices/{invoiceNumber}/document?format=pdf`
- clean manifest: `/api/operations/manifests/{manifestId}/print`
- controlled manifest report:
  `/api/operations/manifests/{manifestId}/report?format=xlsx`
- public tracking: `/api/public/tracking/invoice/{invoiceNumber}`

The clean manifest intentionally omits private contents, cost/payment detail,
and invoice numbers. The full controlled report keeps authorised detail.

## Completion checks

- Creating without a manifest is blocked in the browser and API.
- Country or Air/Sea changes clear an incompatible manifest selection. A city
  change within the same destination country remains compatible.
- Container/flight remains optional at manifest creation and can be edited.
- Initial payment and receipt posting happen in the same create request.
- One BGL invoice number identifies both shipment and invoice.
- The manifest line appears immediately after successful creation.
- Quotation conversion selects a country-corridor-compatible manifest.
- UK → Nigeria Air manifests accept Lagos Island, Mainland, Abuja and other
  Nigerian delivery cities; the delivery city remains on the shipment record.
- Removed shipments can be restored; normal new shipments cannot be left
  unassigned.
