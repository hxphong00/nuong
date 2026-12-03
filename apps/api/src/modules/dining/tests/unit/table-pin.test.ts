import assert from "node:assert/strict";
import { test } from "node:test";
import { tablePin } from "../../utils/table-pin.util";

test("tablePin derives a deterministic 6-digit PIN from a session token", () => {
  const pin = tablePin("sample-session-token");
  assert.match(pin, /^\d{6}$/);
  assert.equal(tablePin("sample-session-token"), pin);
  assert.notEqual(tablePin("another-session-token"), pin);
});
