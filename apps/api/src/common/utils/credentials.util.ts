import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

/** Creates the bootstrap credential once, including concurrent application starts. */
export function loadStaffCredential() {
  if (process.env.NUONG_STAFF_KEY?.trim()) return;
  const dir = process.env.DATA_DIR || ".local";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, "staff.key");
  try {
    writeFileSync(path, randomBytes(24).toString("base64url") + "\n", {
      mode: 0o600,
      flag: "wx",
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  process.env.NUONG_STAFF_KEY = readFileSync(path, "utf8").trim();
  if (!process.env.NUONG_STAFF_KEY)
    throw new Error("Staff credential file must not be empty");
}
