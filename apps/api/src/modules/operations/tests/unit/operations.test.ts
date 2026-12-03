import assert from "node:assert/strict";
import { it, mock } from "node:test";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { OperationsRepository } from "../../repositories/operations.repository";
import { OperationsService } from "../../services/operations.service";
import { Receipt, NewReceipt } from "../../types/operations.types";

it("limits the voucher discount to the sale subtotal and issues zero points on a fully discounted receipt", () => {
  let saved: Receipt;
  const repository = {
    receiptBySession: () => undefined,
    sessionStatus: () => ({ status: "open" }),
    saleLines: () => [{ product_id: "tea", name: "Trà", price: 4000, qty: 2 }],
    activeCampaign: () => ({ minimum: 0, discount: 10000, max_uses: 1 }),
    rewardOwner: () => undefined,
    voucherUseCount: () => ({ count: 0 }),
    ensureMember: mock.fn(() => undefined),
    insertReceipt(receipt: NewReceipt) {
      saved = { ...receipt, paid_at: "2026-02-01", method: "cash" };
    },
    closeSession: mock.fn(() => undefined),
    receiptById: () => saved,
  } satisfies Partial<OperationsRepository>;
  const service = new OperationsService(
    repository as unknown as OperationsRepository,
    { isTransaction: true } as UnitOfWork,
  );
  const receipt = service.checkout("s1", " tv1 ", "gg");
  assert.deepEqual(
    [receipt.subtotal, receipt.discount, receipt.total, receipt.points_earned],
    [8000, 8000, 0, 0],
  );
  assert.deepEqual(repository.ensureMember.mock.calls[0].arguments, ["TV1"]);
  assert.deepEqual(repository.closeSession.mock.calls[0].arguments, ["s1"]);
});

it("rejects redemption below the points threshold before issuing a voucher", () => {
  const repository = {
    redemptionByKey: () => undefined,
    memberBalance: () => ({ code: "TV1", points: 19 }),
    insertRewardVoucher: mock.fn(() => undefined),
  } satisfies Partial<OperationsRepository>;
  const service = new OperationsService(
    repository as unknown as OperationsRepository,
    { isTransaction: true } as UnitOfWork,
  );
  assert.throws(
    () => service.redeemPoints("tv1", "test-request"),
    /Cần đủ 20 điểm/,
  );
  assert.equal(repository.insertRewardVoucher.mock.callCount(), 0);
});
