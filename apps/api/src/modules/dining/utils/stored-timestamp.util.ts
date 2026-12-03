/** SQLite legacy timestamps omit their UTC offset; parse them consistently on every host timezone. */
export function parseStoredUtcTimestamp(value: string): number {
  const timestamp = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
    ? value.replace(" ", "T") + "Z" : value;
  return Date.parse(timestamp);
}
