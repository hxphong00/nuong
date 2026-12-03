import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { RolesService } from "../../services/roles.service";
import type { Staff } from "../../types/staff.types";

const cashier: Staff = {
  id: "s1",
  username: "cash",
  display_name: "Thu ngân",
  role: "cashier",
};
function setup() {
  const lookup = mock.fn((token: string) =>
    token === "issued" ? cashier : undefined,
  );
  const unused = () => {
    throw new Error("Unexpected repository operation");
  };
  const service = new RolesService({
    lookupActiveToken: lookup,
    createAccount: unused,
    findByUsername: unused,
    issueToken: unused,
    revokeToken: unused,
    setActive: unused,
    listAccounts: unused,
  });
  return { service, lookup };
}

test("authorizes the cashier only for permissions assigned to the active account", () => {
  const { service, lookup } = setup();
  assert.deepEqual(
    service.authorize("Bearer issued", "cashier:quote"),
    cashier,
  );
  assert.throws(
    () => service.authorize("Bearer issued", "shift:approve"),
    ForbiddenException,
  );
  assert.throws(
    () => service.authorize("Bearer expired", "cashier:quote"),
    UnauthorizedException,
  );
  assert.deepEqual(
    lookup.mock.calls.map((c) => c.arguments),
    [["issued"], ["issued"], ["expired"]],
  );
});

test("validates the header and handles the master credential before looking up staff", () => {
  const { service, lookup } = setup();
  assert.throws(
    () => service.authorize("Basic bad", "menu:read"),
    UnauthorizedException,
  );
  assert.equal(
    service.authorize("Bearer master-value", "staff:manage", "master-value").id,
    "master",
  );
  assert.equal(lookup.mock.callCount(), 0);
});
