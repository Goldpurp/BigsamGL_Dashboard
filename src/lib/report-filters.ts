export interface ReportDateRange {
  fromDate: string;
  toDate: string;
}

function localDateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Converts API timestamps and the dashboard's en-GB display dates into one
 * sortable local date key. Invalid or placeholder values return null.
 */
export function reportRecordDateKey(value?: string | null) {
  const input = String(value ?? "").trim();
  if (!input || /^(not recorded|no |awaiting)/i.test(input)) return null;

  const isoDate = input.match(/^(\d{4}-\d{2}-\d{2})(?:$|T)/)?.[1];
  if (isoDate) {
    if (input.length === 10) return isoDate;
    const instant = new Date(input);
    return Number.isNaN(instant.getTime()) ? isoDate : localDateKey(instant);
  }

  const numericDate = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (numericDate) {
    const [, day, month, year] = numericDate;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const parsed = new Date(input.replace(/\s*·\s*/g, " "));
  return Number.isNaN(parsed.getTime()) ? null : localDateKey(parsed);
}

export function isReportRecordInRange(
  value: string | null | undefined,
  range: ReportDateRange,
) {
  const dateKey = reportRecordDateKey(value);
  return Boolean(
    dateKey && dateKey >= range.fromDate && dateKey <= range.toDate,
  );
}

export function filterReportRecords<T>(
  records: readonly T[],
  dateOf: (record: T) => string | null | undefined,
  range: ReportDateRange,
) {
  return records.filter((record) =>
    isReportRecordInRange(dateOf(record), range),
  );
}
