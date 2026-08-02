# MSC Direct Tracking — Dashboard and Customer Website Contract

The browser must never call, scrape, embed, or redirect to MSC. It sends the
reference to the BiGSAM API; the API authenticates with MSC, normalizes DCSA
Track & Trace v2.2 events, and returns staff-safe drafts.

## Staff dashboard flow

### 1. Connect a reference to a manifest

`PUT /api/operations/tracking/{manifestId}/connection`

Headers:

```text
Authorization: Bearer {accessToken}
X-Active-Branch: manchester
Idempotency-Key: {uuid}
If-Match: "{rowVersion}"  # only when replacing an existing connection
```

Body:

```json
{
  "provider": "MSC",
  "shippingCompanyName": "Mediterranean Shipping Company",
  "externalReference": "DFSU7298082",
  "referenceType": "ContainerNumber",
  "reason": "Attach the MSC reference supplied for this shipment"
}
```

`referenceType` is one of:

- `ContainerNumber`
- `BillOfLading`
- `BookingNumber`

The first successful connection response includes `publicTrackingToken`. Store
the token only in the backend record or a protected customer tracking URL; the
API stores only its hash and cannot return it again.

### 2. Fetch MSC movement

`POST /api/operations/tracking/{manifestId}/sync`

Headers:

```text
Authorization: Bearer {accessToken}
X-Active-Branch: manchester
Idempotency-Key: {uuid}
```

No request body is required. Response:

```json
{
  "manifestId": "uuid",
  "manifestNumber": "BGL000091MNF",
  "provider": "MSC",
  "externalReference": "DFSU7298082",
  "referenceType": "ContainerNumber",
  "eventsReceived": 4,
  "newEventsStored": 2,
  "duplicatesIgnored": 2,
  "isMock": false,
  "replayed": false,
  "syncedAt": "2026-07-23T08:30:00Z",
  "events": [
    {
      "id": "uuid",
      "rowVersion": 1,
      "source": "Provider",
      "reviewState": "Draft",
      "internalTitle": "MSC confirmed LOAD",
      "internalDescription": "MSC container loaded on vessel.",
      "providerStatus": "ACT",
      "publicTitle": null,
      "publicDescription": null,
      "place": "Liverpool Port",
      "occurredAt": "2026-07-23T08:30:00Z",
      "estimatedAt": "2026-08-28T09:00:00Z",
      "reviewedAt": null,
      "publishedAt": null
    }
  ]
}
```

Display `isMock` clearly. `503` means the live MSC credentials or service are
unavailable; it is not permission to fall back to scraping.

### 3. Review a draft

`POST /api/operations/tracking/{manifestId}/events/{eventId}/review`

Send the event `rowVersion` as `If-Match`. Body:

```json
{
  "approve": true,
  "publicTitle": "Container loaded at Liverpool",
  "publicDescription": "MSC confirmed that the shared container has been loaded.",
  "place": "Liverpool Port",
  "estimatedAt": "2026-08-28T09:00:00Z",
  "reason": "Checked against the MSC carrier movement"
}
```

### 4. Publish

`POST /api/operations/tracking/{manifestId}/events/{eventId}/publish`

Send a new `Idempotency-Key` and the reviewed event `rowVersion` in `If-Match`.

```json
{
  "confirmation": "PUBLISH",
  "reason": "Release the checked carrier movement to affected clients"
}
```

Do not show a carrier draft on the customer website before this succeeds.

## Customer website

`GET /api/public/tracking/{publicToken}`

This endpoint is anonymous but rate-limited. It returns only reviewed and
published customer-safe fields. It never returns MSC credentials, raw DCSA
payloads, internal wording, rejected drafts, staff identities, payments, or
manifest contents.

Render the response as a BiGSAM timeline on the current website. Do not add an
MSC outbound link as the primary tracking action.

## Errors the UI must handle

- `400 IDEMPOTENCY_KEY_REQUIRED`: generate and resend with a UUID.
- `404`: manifest, connection, event, or MSC reference not found.
- `409`: persisted data conflict; reload before retrying.
- `412 PRECONDITION_FAILED`: another staff member changed the row; reload.
- `422 MSC_CONTAINER_NUMBER_INVALID`: show the format hint beside the input.
- `429`: wait for `Retry-After`; never loop aggressively.
- `503`: MSC live integration is not configured or temporarily unavailable.
