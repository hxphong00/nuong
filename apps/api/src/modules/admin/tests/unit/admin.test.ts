import assert from "node:assert/strict";
import { it, mock } from "node:test";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { OperationsService } from "../../../operations/services/operations.service";
import { AdminRepository } from "../../repositories/admin.repository";
import { AdminService } from "../../services/admin.service";

it("rejects a campaign limit below redeemed uses without writing the campaign", () => {
  const repository = {
    isPersonalVoucher: () => false,
    voucherUses: mock.fn(() => 2),
    updateCampaign: mock.fn(() => true),
  } satisfies Partial<AdminRepository>;
  const uow = { transaction: <T>(run: () => T) => run() } as UnitOfWork;
  const service = new AdminService(
    repository as unknown as AdminRepository,
    {} as OperationsService,
    uow,
  );
  assert.throws(
    () =>
      service.updateVoucher({
        code: " test ",
        discount: 2000,
        minimum: 0,
        max_uses: 1,
        active: true,
      }),
    /2 lượt đã dùng/,
  );
  assert.deepEqual(repository.voucherUses.mock.calls[0].arguments, ["TEST"]);
  assert.equal(repository.updateCampaign.mock.callCount(), 0);
});
