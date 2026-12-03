import { createHash } from "node:crypto";

/** Derive a deterministic 6-digit table PIN from a session token for legacy /api/join clients. */
export function tablePin(token: string): string {
  return String(
    parseInt(
      createHash("sha256").update(token).digest("hex").slice(0, 12),
      16,
    ) % 1000000,
  ).padStart(6, "0");
}
