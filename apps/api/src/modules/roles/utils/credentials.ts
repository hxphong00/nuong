import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

const iterations = 100_000;

export function hashPassword(password: string) {
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  return [
    "pbkdf2_sha256",
    iterations,
    salt.toString("hex"),
    digest.toString("hex"),
  ].join("$");
}

export function verifyPassword(password: string, stored: string) {
  const parts = stored.split("$");
  if (
    parts.length !== 4 ||
    parts[0] !== "pbkdf2_sha256" ||
    !/^[1-9][0-9]*$/.test(parts[1]) ||
    !/^(?:[a-f\d]{2})+$/i.test(parts[2]) ||
    !/^[a-f\d]{64}$/i.test(parts[3])
  )
    return false;
  const rounds = Number(parts[1]);
  if (!Number.isSafeInteger(rounds) || rounds > 2_147_483_647) return false;
  const digest = pbkdf2Sync(
    password,
    Buffer.from(parts[2], "hex"),
    rounds,
    32,
    "sha256",
  );
  return timingSafeEqual(digest, Buffer.from(parts[3], "hex"));
}

export function matchesKey(token: string, masterKey: string): boolean {
  const provided = Buffer.from(token);
  const expected = Buffer.from(masterKey);
  return (
    provided.length === expected.length && timingSafeEqual(provided, expected)
  );
}
export const newStaffId = () => randomBytes(8).toString("hex");
export const newStaffToken = () => randomBytes(32).toString("base64url");
