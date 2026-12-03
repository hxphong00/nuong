import assert from "node:assert/strict";
import { it, mock } from "node:test";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { ShiftsRepository } from "../../repositories/shifts.repository";
import { ShiftsService } from "../../services/shifts.service";

it("prevents split refunds from exceeding the settled amount", () => {
  const repository = {
    refundByKey: () => undefined,
    receiptTotal: () => ({ total: 100000 }),
    refundedTotal: () => ({ amount: 80000 }),
    insertRefund: mock.fn(() => undefined),
  } satisfies Partial<ShiftsRepository>;
  const uow = { transaction: <T>(run: () => T) => run() } as UnitOfWork;
  const service = new ShiftsService(
    repository as unknown as ShiftsRepository,
    uow,
  );
  assert.throws(
    () =>
      service.createRefund(
        "receipt",
        20001,
        "Trả món",
        "An",
        "Bình",
        "request-two",
      ),
    /vượt quá/,
  );
  assert.equal(repository.insertRefund.mock.callCount(), 0);
});
