import { describe, expect, it } from "vitest";
import {
  filterReportRecords,
  isReportRecordInRange,
  reportRecordDateKey,
} from "../lib/report-filters";

const august = { fromDate: "2026-08-01", toDate: "2026-08-31" };

describe("report date filters", () => {
  it("normalizes ISO, en-GB display and numeric dates", () => {
    expect(reportRecordDateKey("2026-08-16")).toBe("2026-08-16");
    expect(reportRecordDateKey("16 Aug 2026 · 14:21")).toBe("2026-08-16");
    expect(reportRecordDateKey("16/08/2026")).toBe("2026-08-16");
  });

  it("uses an inclusive from and to boundary", () => {
    expect(isReportRecordInRange("01 Aug 2026", august)).toBe(true);
    expect(isReportRecordInRange("31 Aug 2026 · 23:59", august)).toBe(true);
    expect(isReportRecordInRange("31 Jul 2026", august)).toBe(false);
    expect(isReportRecordInRange("01 Sep 2026", august)).toBe(false);
  });

  it("does not treat placeholders or invalid values as dated records", () => {
    expect(isReportRecordInRange("Not recorded", august)).toBe(false);
    expect(isReportRecordInRange("Awaiting manifest", august)).toBe(false);
    expect(isReportRecordInRange("not-a-date", august)).toBe(false);
  });

  it("filters complete record objects through their authoritative date", () => {
    const records = [
      { id: "old", issued: "31 Jul 2026" },
      { id: "start", issued: "01 Aug 2026" },
      { id: "new", issued: "16 Aug 2026 · 09:30" },
    ];
    expect(
      filterReportRecords(records, (record) => record.issued, august).map(
        (record) => record.id,
      ),
    ).toEqual(["start", "new"]);
  });
});
