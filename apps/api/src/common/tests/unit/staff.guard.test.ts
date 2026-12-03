import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { staffAuthorized, StaffGuard } from "../../guards/staff.guard";
test("staff access fails closed when credential is absent and rejects malformed headers", () => {
  const before = process.env.NUONG_STAFF_KEY;
  try {
    delete process.env.NUONG_STAFF_KEY;
    assert.equal(staffAuthorized("Bearer undefined"), false);
    process.env.NUONG_STAFF_KEY = "staff-test";
    for (const header of [
      undefined,
      "",
      "staff-test",
      "Bearer staff",
      "Bearer staff-test-other",
    ])
      assert.equal(staffAuthorized(header), false);
    assert.equal(staffAuthorized("Bearer staff-test"), true);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: "Bearer wrong" } }),
      }),
    };
    assert.throws(
      () =>
        new StaffGuard().canActivate(context as unknown as ExecutionContext),
      UnauthorizedException,
    );
  } finally {
    if (before === undefined) delete process.env.NUONG_STAFF_KEY;
    else process.env.NUONG_STAFF_KEY = before;
  }
});
