# Dashboard local test accounts and data

Last aligned with the API: 24 July 2026

The local login screen exposes shortcuts for the connected API seed accounts.
The shortcut panel is visible only on a local hostname or when local mock auth
is explicitly enabled. It is not shown on the production website.

## Main test accounts

Password for every local staff account:

`BiGSAM-Local-Staff-2026!`

| Test view | Email | Expected access |
| --- | --- | --- |
| UK Super Admin | `superadmin.uk@bigsamgl.test` | Universal UK, Nigeria and China branch control |
| Lagos Operator | `operator.lagos@bigsamgl.test` | Lagos operations, manifests, cargo and tracking |
| Guangzhou Operator | `operator.guangzhou@bigsamgl.test` | Guangzhou operations, manifests, cargo and tracking |

Additional local roles:

- `sales.uk@bigsamgl.test`
- `finance.lagos@bigsamgl.test`
- `warehouse.china@bigsamgl.test`
- `delivery.lagos@bigsamgl.test`
- `admin.uk@bigsamgl.test`

## What should appear

The local dashboard should show connected records across sales, contacts,
operations, tracking, finance, purchases, inventory, pricing, schedule,
attendance, staff administration, communications, reporting, and audit
history. Opening a shipment or manifest should lead back to the same client,
invoice, cargo record, route, branch currency, tracking data, and financial
documents.

Invoice numbers are immutable and new records use the non-enumerable `BGL{12 random digits}INV` structure. Receipt,
manifest, transaction, purchase, payout, and credit-note records have their
own unique company sequences.

For backend coverage, credentials, record counts, document formats, and reset
instructions, see the API guide:

`BigsamGL_Api/docs/LOCAL_CONTROL_CENTRE_SEED.md`
