import assert from "node:assert/strict";
import { test } from "node:test";
import { parseStoredUtcTimestamp } from "../../utils/stored-timestamp.util";

test("stored order timestamps preserve milliseconds and legacy SQLite UTC on every host timezone", () => {
  const oldTimezone = process.env.TZ;
  try {
    process.env.TZ = "Asia/Ho_Chi_Minh";
    const expected = Date.UTC(2026, 11, 3, 2, 0, 0, 999);
    assert.equal(parseStoredUtcTimestamp("2026-12-03 02:00:00.999"), expected);
    assert.equal(parseStoredUtcTimestamp("2026-12-03T02:00:00.999Z"), expected);
    assert.equal(parseStoredUtcTimestamp("2026-12-03T09:00:00.999+07:00"), expected);
    assert.ok(Number.isNaN(parseStoredUtcTimestamp("not a timestamp")));
  } finally {
    if (oldTimezone === undefined) delete process.env.TZ; else process.env.TZ = oldTimezone;
  }
});
