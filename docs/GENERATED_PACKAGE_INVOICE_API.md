# Package, generated invoice, payment, referral and loyalty contract

This is the dashboard implementation contract for the simple Operations manifest screen. OpenAPI remains the final authority for exact generated TypeScript types.

## Add package modal

The customer name is a normal text input, not a fixed dropdown. While the user types, call:

`GET /api/operations/manifests/customer-name-suggestions?name={typedName}&take=8`

Label the field **Customer's name**. Selecting a result writes its `customerId` into
`customer.existingCustomerId` and displays the stored name, phone and any saved email. If no result is
selected, collect name and phone for a new customer. Customer email is optional in this shipment
workflow. The backend saves the new customer and a primary Client contact in the same transaction
as the shipment, generates the next short `ID-01` style number and capitalises the name before
storage. A `409` response is the existing duplicate-review workflow and must be shown before
resubmission.

The optional referrer uses the same suggestion response but must always select an existing customer. Send only that customer's ID; never create a referrer from free text.

```json
{
  "customer": {
    "name": "Ada Okafor",
    "existingCustomerId": null,
    "phone": "+2348000000000",
    "duplicateReviewId": null
  },
  "receiver": {
    "name": "Chidi Okafor"
  },
  "invoice": {
    "amount": 60000,
    "paymentMethod": "BankTransfer"
  },
  "pricing": {
    "chargeBasis": "SeaBoxesAndItems",
    "negotiationReference": null,
    "lines": [
      {
        "type": "SeaBox",
        "description": "Garment cartons",
        "boxSize": "Large",
        "quantity": 3,
        "unitPrice": 20000,
        "lengthCm": null,
        "widthCm": null,
        "heightCm": null,
        "actualWeightKg": null,
        "volumetricDivisor": null
      }
    ]
  },
  "referrerCustomerId": "ID-02",
  "cargoItemId": null,
  "shippingBatchId": null,
  "shipmentMovementId": null,
  "shipmentContainerId": null,
  "senderName": "Ada Okafor",
  "packageDescription": "Three cartons of garments",
  "quantity": 3,
  "actualWeightKg": 42.5,
  "costWeightKg": 48,
  "handoverMethod": "Delivery",
  "handoverAddress": "21 Delivery Avenue",
  "handoverCity": "Lagos",
  "notes": null
}
```

Submit to `POST /api/operations/manifests/{manifestId}/entries`.

The backend creates the customer when needed, one system-numbered invoice, confirmed full payment, money-in transaction, receipt and accounting entries together. The invoice uses the exact server date/time, has no payment-terms input, derives its currency from the route origin/issuer, and cannot be shared with another package entry.

Only the receiver name is required. It belongs to the shipment entry and does not overwrite the
paying customer's contact.

Pricing rules:

- `AirWeightAndDimensions` is available only on Air manifests. Every line is `AirWeight` and
  supplies quantity, actual weight, length, width, height, volumetric divisor and rate per
  billable kg. The backend calculates volumetric and billable weight. Entry quantity, actual
  weight, cost weight and invoice amount must match that calculation.
- `SeaBoxesAndItems` is available only on Sea manifests. Lines are `SeaBox` (with `boxSize`) or
  `SeaItem`. Total price is quantity × unit price across all lines; weight never calculates the
  standard Sea price.
- `Negotiated` is valid for Air or Sea and covers machinery or other non-standard cargo. Use
  `Negotiated` lines and optionally store the approval/quote in `negotiationReference`.
- The invoice amount must equal the server-verifiable pricing-line total to the nearest penny/kobo.

Carrier movement and container values are null during creation. Assign them later through Edit after the invoice exists.

## Read-only invoice panel

Open the separate invoice panel with:

`GET /api/operations/manifests/{manifestId}/entries/{entryId}/invoice`

Show invoice number, customer, issuer, exact issue/payment date and time, currency, amount, paid amount, zero balance, payment method/reference, receipt number and lines. `isReadOnly` is always true. Do not render an invoice Edit button and never send an invoice number from a form.

Open the calculation evidence with:

`GET /api/operations/manifests/{manifestId}/entries/{entryId}/pricing`

For Air, show dimensions, actual, volumetric and billable weight. For Sea, show each box/item and
unit price. For negotiated work, show the description and agreement reference. This response is
read-only because it supports the protected invoice.

## Edit package modal

`PUT /api/operations/manifests/{manifestId}/entries/{entryId}` accepts only operational fields:

```json
{
  "cargoItemId": "optional-cargo-uuid",
  "shippingBatchId": "optional-batch-uuid",
  "shipmentMovementId": "optional-flight-or-sailing-uuid",
  "shipmentContainerId": "optional-sea-container-uuid",
  "receiver": {
    "name": "Chidi Okafor",
    "phone": "+2348111111111",
    "email": "chidi@example.com"
  },
  "senderName": "Corrected sender",
  "packageDescription": "Corrected operational description",
  "quantity": 3,
  "actualWeightKg": 42.5,
  "costWeightKg": 48,
  "handoverMethod": "Delivery",
  "handoverAddress": "21 Delivery Avenue",
  "handoverCity": "Lagos",
  "notes": "Operational note"
}
```

Customer, invoice, amount, currency, payment, pricing, referrer and awarded points are deliberately
absent. Receiver details remain editable because the person receiving the goods can change without
rewriting the protected invoice.

## Loyalty views

- `GET /api/loyalty/customers/{customerId}` returns current/lifetime points and paginated append-only history.
- `GET /api/loyalty/leaderboard` returns the paginated lifetime-points ranking.

A paid referred shipment awards 10 points once. Display `referralPointsAwarded` from the entry response and API ledger values; do not calculate or duplicate points in the browser.
