import { createHash } from "node:crypto";

// Preserve json.dumps(sort_keys=True) fingerprints stored by the earlier application.
function serialize(value: unknown): string {
  if (typeof value === "string")
    return JSON.stringify(value).replace(
      /[\u007f-\uffff]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    );
  if (Array.isArray(value)) return "[" + value.map(serialize).join(", ") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .map(([k, v]) => serialize(k) + ": " + serialize(v))
        .join(", ") +
      "}"
    );
  return JSON.stringify(value);
}
export function orderFingerprint(
  items: Record<string, number>,
  note: string,
): string {
  const sorted = Object.fromEntries(
    Object.entries(items).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  return createHash("sha256")
    .update(serialize([sorted, note]))
    .digest("hex");
}
export function tablePin(token: string): string {
  return String(
    parseInt(
      createHash("sha256").update(token).digest("hex").slice(0, 12),
      16,
    ) % 1000000,
  ).padStart(6, "0");
}
