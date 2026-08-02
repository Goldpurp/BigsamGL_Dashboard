# Contributing to the BiGSAM Control Centre

This dashboard is a client of the BiGSAM API. The API remains authoritative for
identity, document numbers, money, branch access, tracking publication, audit
history, and report calculations.

## Start locally

Use Node.js 22.12 or newer and npm 11.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Keep all mock flags `false` for integration work. Use mock mode only for an
explicit visual-development task.

## Change workflow

1. Create a short-lived branch from the current integration branch.
2. Keep each pull request focused on one workflow or contract change.
3. Update the API contract or adapter before changing a screen that consumes it.
4. Include the affected permission, branch, loading, empty, error, and retry
   states in the review notes.
5. Run `npm run check` and `npm audit --omit=dev --audit-level=high`.
6. Require review before merging changes to authentication, finance, tracking,
   imports, staff access, or public customer data.

## Code boundaries

- `src/pages` composes user workflows. A page must not issue raw network calls.
- `src/context/LiveOperationsContext.tsx` adapts API payloads into view models.
- `src/context/MockOperationsContext.tsx` is isolated visual-development data.
- `src/lib/api-client.ts` owns authentication refresh, correlation IDs, branch
  headers, cancellation, and problem-response parsing.
- `src/types.ts` contains dashboard view types, not copies of backend entities.
- `src/components` contains reusable presentation and interaction components.

Use the manifest as the shipment header. Customer packages are manifest lines
identified by their immutable system-generated invoice number. Do not restore a
separate cargo-allocation workflow.

## Contract checklist

- Send `X-Active-Branch` for scoped work.
- Send a UUID `Idempotency-Key` for retry-sensitive writes.
- Send `If-Match` when the API supplies an ETag or row version.
- Use server pagination for growing lists.
- Keep currencies separate.
- Show `409`, `412`, `422`, and `429` responses as actionable messages.
- Never infer permissions from a role name; use `/api/auth/me`.
- Never expose provider references or raw MSC payloads on public screens.

Every `VITE_*` value is visible in browser code. Secrets belong in the API
deployment environment, never in this repository.
