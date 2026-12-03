import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import { secretsEqual } from "../../../common/utils/crypto.util";
import { randomHex, randomToken } from "../../../common/utils/id.util";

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

export const matchesKey = secretsEqual;
export const newStaffId = () => randomHex(8);
export const newStaffToken = () => randomToken(32);
