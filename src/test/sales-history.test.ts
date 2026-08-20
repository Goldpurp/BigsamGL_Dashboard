import { describe, expect, it } from "vitest";
import { newestSalesFirst } from "../lib/sales-history";

describe("newestSalesFirst", () => {
  it("keeps the full sales history and orders valid creation times newest first", () => {
    const records = [
      { id: "delivered-old", createdAt: "2026-07-01T08:00:00Z" },
      { id: "active-new", createdAt: "2026-08-18T20:00:00Z" },
      { id: "departed-middle", createdAt: "2026-08-01T12:00:00Z" },
    ];

    const result = newestSalesFirst(records, (record) => record.createdAt);

    expect(result.map((record) => record.id)).toEqual([
      "active-new",
      "departed-middle",
      "delivered-old",
    ]);
    expect(result).toHaveLength(records.length);
    expect(records[0]?.id).toBe("delivered-old");
  });

  it("retains legacy rows without a creation timestamp in their original order", () => {
    const records = [
      { id: "legacy-one" },
      { id: "new", createdAt: "2026-08-18T20:00:00Z" },
      { id: "legacy-two", createdAt: "not-a-date" },
    ];

    expect(
      newestSalesFirst(records, (record) => record.createdAt).map((record) => record.id),
    ).toEqual([
      "new",
      "legacy-one",
      "legacy-two",
    ]);
  });
});
