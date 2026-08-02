# Current modal shipment workflow

The current BiGSAM dashboard visual system is authoritative. Do not replace the shipment drawer, form sections, cards, typography, navigation, or action patterns with the former Capium interface.

Build on the current modal/drawer with these behaviors:

1. Select the active hub. All data and prices reload for that hub.
2. Find or create the customer and receiver.
3. Choose Air or Sea and the managed country route.
4. For Air, measure each physical package separately. Every row has quantity, optional description (default `Box`), actual kg, length, width and height. Show rounded whole actual, volumetric and selected Cost kg per row, plus shipment totals.
5. For Sea, add each box or item as a separate row with size, quantity, amount and optional description. Sizes are Extra small, Small, Medium, Large, Extra large, and Other. Use Other for machinery, pallets and unusual cargo. Sea weight and dimensions are not billing requirements.
6. Use catalogue prices by default. Permit an approved applied price with a mandatory audit reason.
7. Select the compatible dated hub-corridor manifest.
8. Show the invoice total, optional discount, due date, initial payment, and balance before confirmation.
9. Save the shipment, invoice, initial receipt when paid, and manifest membership as one operation.

The handling selector contains `Non-fragile`, `Fragile`, and `Mixed`. Mixed is used when the same shipment contains both fragile and non-fragile entries.

## Receipt presentation

Keep financial payment details in the normal receipt section. Render warehouse-facing shipment confirmation in a separate blue-tinted panel titled **Hub verification**.

That panel must show:

- total physical quantity and a per-entry quantity summary;
- Air actual, volumetric and charged whole kilograms;
- Sea size and quantity rows;
- no service-fee rows in the physical quantity count.

Only when volumetric weight is higher than actual weight, display the short customer explanation beneath the verification table. The downloaded server PDF is authoritative; the local branded PDF generator remains an offline/mock fallback.

Manifest lists use three printable row treatments:

- green: pickup at the receiving hub;
- blue: delivery within the receiving hub country;
- amber: onward international delivery from the receiving hub.

See the backend contract at `docs/ITEMIZED_SHIPMENT_PRICING_AND_HUB_MANIFESTS.md` in the API repository.
