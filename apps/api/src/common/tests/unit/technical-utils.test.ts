import assert from "node:assert/strict";
import { test } from "node:test";
import { secretsEqual } from "../../utils/crypto.util";
import { bearerToken } from "../../utils/auth-header.util";
import { utcTimestampSeconds } from "../../utils/date-time.util";
import { newCompactUuid, newId, randomHex, randomToken } from "../../utils/id.util";
import { normalizeCode } from "../../utils/normalized-code.util";
import { identifierSchema } from "../../validation/identifier.schema";

test("secret comparison handles Unicode byte lengths and unequal lengths without throwing", () => {
  assert.equal(secretsEqual("bí-mật 🔑", "bí-mật 🔑"), true);
  for (const [actual, expected] of [["", "key"], ["key-more", "key"], ["é", "xx"], ["clé", "cle"]])
    assert.equal(secretsEqual(actual, expected), false);
});

test("Bearer parsing preserves existing scheme casing and whitespace behavior", () => {
  assert.equal(bearerToken("  bEaReR\tissued-token  "), "issued-token");
  for (const header of [undefined, null, 12, "", "Basic token", "Bearer", "Bearer   "])
    assert.equal(bearerToken(header), undefined);
});

test("audit timestamps keep whole seconds and the explicit UTC offset", () => {
  assert.equal(utcTimestampSeconds(new Date("2026-12-03T09:00:00.999+07:00")), "2026-12-03T02:00:00+00:00");
});

test("identifier factories retain stored hexadecimal and base64url formats and byte lengths", () => {
  assert.match(newId(), /^[a-f0-9]{24}$/);
  assert.match(newCompactUuid(), /^[a-f0-9]{12}4[a-f0-9]{3}[89ab][a-f0-9]{15}$/);
  for (const bytes of [6, 8, 12]) assert.match(randomHex(bytes), new RegExp("^[a-f0-9]{" + bytes * 2 + "}$"));
  for (const bytes of [24, 32]) {
    const token = randomToken(bytes);
    assert.match(token, /^[a-zA-Z0-9_-]+$/);
    assert.equal(Buffer.from(token, "base64url").length, bytes);
  }
});

test("shared technical identifiers trim whitespace and retain the 200-character route limit", () => {
  assert.equal(identifierSchema.parse("  station-id  "), "station-id");
  assert.equal(identifierSchema.parse("x".repeat(200)).length, 200);
  for (const value of [" ", "x".repeat(201), null, 123])
    assert.equal(identifierSchema.safeParse(value).success, false);
});

test("normalized alphanumeric code helper trims, uppercases and validates member/voucher codes", () => {
  assert.equal(normalizeCode(null, "Mã"), null);
  assert.equal(normalizeCode("   ", "Mã"), null);
  assert.equal(normalizeCode("  nuong_50-a ", "Mã voucher"), "NUONG_50-A");
  assert.throws(() => normalizeCode(123, "Mã hội viên"), /chuỗi ký tự/);
  assert.throws(() => normalizeCode("bad code!", "Mã hội viên"), /1–32/);
});
