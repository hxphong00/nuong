import assert from "node:assert/strict";
import { test } from "node:test";
import { guestUrl } from "../../utils/guest-url.util";

test("printed guest links use a configured web origin and reject unsuitable URLs", () => {
  assert.equal(guestUrl(""), null);
  assert.equal(guestUrl(" http://10.10.10.48:8077/ "), "http://10.10.10.48:8077");
  assert.equal(guestUrl("https://quan.example"), "https://quan.example");
  for (const value of ["invalid", "javascript:alert(1)", "ftp://host", "http://user:pass@host", "https://host/path", "https://host/#table=B01", "https://host/?q=1"])
    assert.throws(() => guestUrl(value));
});
