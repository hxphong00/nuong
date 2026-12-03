export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value) + " đ";
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Không thể thực hiện thao tác.";

// SQLite timestamps without an offset are UTC, like the API's ISO timestamps.
function parseUtcDate(value: string): Date {
  const normalized = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  return new Date(normalized);
}

export function dateTime(value: string) {
  return parseUtcDate(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export function timeOnly(value: string) {
  return parseUtcDate(value).toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
