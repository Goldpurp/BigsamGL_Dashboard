# Dashboard backend contract

The authoritative dashboard integration contract is maintained with the API at:

`/Users/mac/Desktop/BigsamGL_Api/docs/DASHBOARD_API_CONTRACT_2026-07-23.md`

Last aligned: 23 July 2026.

Implementation rules:

- call `/api/auth/me` after login and refresh;
- always send `X-Active-Branch`;
- use `/api/integrations/exchange-rates/latest`, never the retired Capium adapter;
- create shipment invoices only through `POST /api/customer-shipments`;
- address finance documents by invoice or receipt number;
- use the report catalog/preview/export-job workflow for downloads;
- use the manifest `print` route for the operations-safe PDF and `report?format=` for controlled PDF/XLSX/DOCX exports;
- render branch and currency sections separately;
- use `/api/clients` for the minimal client directory;
- use `/api/admin/staff` for lifecycle administration;
- use `/api/notification-preferences` and the compact `/api/dashboard/overview/*` routes;
- use `/api/imports` for staged historical migration;
- remove links to all endpoints documented as `410 Gone`.

Swagger is the machine-readable source of truth. The full human-readable route and behavior list is in the API contract named above.
