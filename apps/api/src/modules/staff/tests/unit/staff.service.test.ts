import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { StaffService } from "../../services/staff.service";
import { DiningService } from "../../../dining/services/dining.service";
import { OperationsService } from "../../../operations/services/operations.service";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";

test("cashier rejects payment if the amount changed after confirmation", () => {
  const operations = { checkout: () => ({ id: "receipt", total: 306000 }) };
  const uow = { transaction: <T>(work: () => T) => work() };
  const staff = new StaffService(
    {} as DiningService,
    operations as unknown as OperationsService,
    uow as UnitOfWork,
  );
  assert.throws(
    () => staff.checkout({ session: "visit", expected: 356000 }),
    /Tiền bàn vừa thay đổi/,
  );
  assert.equal(
    staff.checkout({ session: "visit", expected: 306000 }).id,
    "receipt",
  );
});
test("quote runs checkout through the rollback preview within a transaction", () => {
  const events: string[] = [];
  const operations = {
    checkout: () => {
      events.push("checkout");
      return { id: "preview", total: 306000 };
    },
  };
  const uow = {
    transaction: <T>(work: () => T) => {
      events.push("transaction");
      return work();
    },
    preview: <T>(work: () => T) => {
      events.push("preview");
      return work();
    },
  };
  const staff = new StaffService(
    {} as DiningService,
    operations as unknown as OperationsService,
    uow as UnitOfWork,
  );
  assert.equal(staff.quote({ session: "visit" }).total, 306000);
  assert.deepEqual(events, ["transaction", "preview", "checkout"]);
});
