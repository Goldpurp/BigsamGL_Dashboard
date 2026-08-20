/**
 * Returns a new array ordered by immutable creation time. Missing legacy
 * timestamps remain visible after timestamped records and preserve their
 * original API order.
 */
export function newestSalesFirst<T>(
  records: readonly T[],
  createdAt: (record: T) => string | null | undefined,
): T[] {
  return records
    .map((record, index) => {
      const timestamp = Date.parse(createdAt(record) ?? "");
      return {
        record,
        index,
        timestamp: Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY,
      };
    })
    .sort((left, right) => right.timestamp - left.timestamp || left.index - right.index)
    .map(({ record }) => record);
}
