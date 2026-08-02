# BiGSAM Global Logistics Control Centre

Internal React/TypeScript dashboard for the BiGSAM API. Local and production
are separated so development work can continue safely while production uses the
approved backend only.

## Local setup

Requirements: Node.js 22.12 or newer and npm 11.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

The dashboard tries `http://localhost:4173` first. If `4173` is already busy,
local dev automatically uses the next free port and prints it in the terminal.
Its Vite proxy sends `/api` to `http://127.0.0.1:5120`, so
`VITE_API_BASE_URL` stays empty locally.
Use `npm run dev:strict` only when you need the server to fail unless `4173`
is free.

The normal local values are:

```text
VITE_APP_ENV=local
VITE_DEV_HOST=127.0.0.1
VITE_STRICT_PORT=false
VITE_USE_LOCAL_AUTH=true
VITE_USE_LOCAL_DATA=true
VITE_USE_LOCAL_INTEGRATIONS=true
VITE_USE_MOCK_AUTH=true
VITE_USE_MOCK_INTEGRATIONS=true
VITE_USE_MOCK_ATTENDANCE=false
VITE_USE_MOCK_DATA=true
```

The API client sends `X-BiGSAM-App-Environment: local`, keeps access tokens in
memory, uses the credentialed HttpOnly refresh cookie, adds a correlation ID and
device ID, and retries a request once after a successful refresh. Do not move
tokens, passwords or confidential records into `localStorage`.

## Release checks

```bash
npm run check
npm audit --omit=dev --audit-level=high
docker build -t bigsamgl-dashboard .
```

Production builds must set:

```text
VITE_API_BASE_URL=https://api.bigsamgl.com
VITE_APP_ENV=production
VITE_USE_LOCAL_AUTH=false
VITE_USE_LOCAL_DATA=false
VITE_USE_LOCAL_INTEGRATIONS=false
VITE_USE_MOCK_AUTH=false
VITE_USE_MOCK_INTEGRATIONS=false
VITE_USE_MOCK_ATTENDANCE=false
VITE_USE_MOCK_DATA=false
```

Every `VITE_*` value is public browser code. Never place database, MSC, email,
payment or other provider secrets in this project.

## API ownership

The backend owns:

- authentication, sessions, roles, permissions and branch membership;
- client identity and duplicate decisions;
- immutable invoice/document number allocation;
- quotations, invoices, credit notes, receipts and payment state;
- Air/Sea manifest data and later carrier/container assignment;
- MSC synchronization, draft review and customer publication;
- accounting, purchases, inventory and report calculations;
- auditing, idempotency, concurrency and location validation.

The dashboard owns presentation, form state and customer-friendly validation.
It must not calculate an authoritative invoice number, payment outcome, exchange
rate, tracking status, staff permission or accounting balance.

## Authoritative workflows

### Authentication

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/sessions`

### Customer shipments and manifests

- `GET|POST /api/customer-shipments`
- `GET|POST /api/operations/manifests`
- `GET|PATCH|DELETE /api/operations/manifests/{manifestId}`
- `POST /api/operations/manifests/{manifestId}/lines`
- `PATCH|DELETE /api/operations/manifests/{manifestId}/lines/{lineId}`
- safe print and controlled report routes under the selected manifest

Use `GET /api/operations/manifests?includeLines=true&page=&pageSize=` for the
manifest table. The API batches the page's package lines; do not load each
manifest separately.

One customer package has one system-generated invoice number that also
identifies the shipment. A dated manifest is selected before save; the backend
creates the invoice, shipment, initial settlement, and matching manifest line
atomically. Removed shipments can later be restored or reassigned by invoice.

### Quotations, incoming money, and legacy data

- `GET|POST /api/sales/quotations`
- `PATCH /api/sales/quotations/{quotationId}/status`
- `POST /api/sales/quotations/{quotationId}/convert-to-invoice`
- `POST /api/finance/inflows`
- `POST /api/imports/preview`
- `POST /api/imports/{batchId}/commit`

The API generates quotation, receipt, transaction, and journal identities.
Legacy Excel/CSV data is uploaded as the original file, previewed, validated,
and only then committed. The dashboard must not silently overwrite existing
clients or invoices.

### MSC tracking

- `PUT /api/operations/tracking/{manifestId}/connection`
- `POST /api/operations/tracking/{manifestId}/sync`
- `POST /api/operations/tracking/{manifestId}/manual-events`
- `POST /api/operations/tracking/{manifestId}/events/{eventId}/review`
- `POST /api/operations/tracking/{manifestId}/events/{eventId}/publish`
- `POST /api/operations/tracking/{manifestId}/notify-affected-clients`

MSC credentials and raw payloads remain server-side. Imported movements are
private drafts until a staff member reviews and publishes BiGSAM wording.

### Public handoff

Customers track with:

`GET /api/public/tracking/invoice/{BGL…INV}`

The public response never contains the MSC container, bill-of-lading, booking
reference, draft event or raw carrier payload.

## Contract rules

- Send `Idempotency-Key` for create, payment, publish and other retry-sensitive
  writes.
- Send `If-Match` with the current row version for guarded edits.
- Send `X-Active-Branch` for branch-scoped work.
- Respect `400`, `401`, `403`, `404`, `409`, `410`, `412`, `422` and `429`
  problem responses instead of replacing them with generic success messages.
- Paginate growing lists and cancel stale searches.
- Keep currencies separate; never sum GBP, NGN and CNY in the browser.

Backend handoff documents live in the API repository:

- `docs/COMMERCIAL_MANIFEST_WORKFLOW_2026-07-27.md`
- `docs/DASHBOARD_API_CONTRACT_2026-07-23.md`
- `docs/MSC_DIRECT_TRACKING.md`
- `docs/CUSTOMER_WEBSITE_BACKEND_INTEGRATION.md`
- `CONTRIBUTING.md`
- `PRODUCTION_DEPLOYMENT.md`

Repository contribution rules are in this project's `CONTRIBUTING.md`.
The dashboard-specific current handoff is
`BACKEND_COMMERCIAL_MANIFEST_HANDOFF_2026-07-27.md`.
