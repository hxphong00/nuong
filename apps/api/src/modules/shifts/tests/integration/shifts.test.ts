import "reflect-metadata";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { ShiftsRepository } from "../../repositories/shifts.repository";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { ShiftsService } from "../../services/shifts.service";

describe("Cash shifts and approved refunds", () => {
  let db: DatabaseService;
  let service: ShiftsService;

  beforeEach(() => {
    db = new DatabaseService(":memory:");
    service = new ShiftsService(new ShiftsRepository(db), new UnitOfWork(db));
  });
  afterEach(() => db.onModuleDestroy());

  function receipt(amount: number, paidAt?: string) {
    const session = randomUUID(),
      id = randomUUID();
    db.transaction(() => {
      db.run(
        "INSERT INTO sessions VALUES(?,'B01','closed',?)",
        session,
        randomUUID(),
      );
      db.run(
        `INSERT INTO receipts(id,session_id,subtotal,discount,total,points_earned,paid_at)
              VALUES (?,?,?,0,?,0,COALESCE(?,CURRENT_TIMESTAMP))`,
        id,
        session,
        amount,
        amount,
        paidAt ?? null,
      );
    });
    return id;
  }

  it("opens a single shift, requires staff and validates opening cash", () => {
    assert.equal(service.currentShift(), null);
    assert.throws(() => service.openShift("  ", 500000), BadRequestException);
    for (const value of [-1, 0.7, true, "0"])
      assert.throws(() => service.openShift("An", value), BadRequestException);
    const shift = service.openShift(" An ", 500000);
    assert.equal(shift.opened_by, "An");
    assert.equal(shift.opening_cash, 500000);
    assert.equal(service.currentShift()?.id, shift.id);
    assert.throws(() => service.openShift("Bình", 10000), /Đã có ca/);
    assert.throws(() => service.shiftSummary("missing"), /Không tìm thấy ca/);
  });

  it("records cash movements against the open shift and requires a reason", () => {
    assert.throws(
      () => service.recordCashMovement("in", 10000, "Bổ sung", "An"),
      /Chưa có ca/,
    );
    const shift = service.openShift("An", 500000);
    const movement = service.recordCashMovement(
      "in",
      150000,
      " Bổ sung ",
      "Bình",
    );
    assert.equal(movement.shift_id, shift.id);
    assert.equal(movement.reason, "Bổ sung");
    assert.equal(
      service.recordCashMovement("out", 50000, "Mua đá", "An").amount,
      50000,
    );
    assert.throws(
      () => service.recordCashMovement("other", 10000, "Chi", "An"),
      BadRequestException,
    );
    assert.throws(
      () => service.recordCashMovement("in", 0, "Chi", "An"),
      BadRequestException,
    );
    assert.throws(
      () => service.recordCashMovement("in", 100, "", "An"),
      BadRequestException,
    );
    assert.throws(
      () => service.recordCashMovement("out", 100, "Chi", ""),
      BadRequestException,
    );
    assert.equal(service.shiftSummary(shift.id).expected_cash, 600000);
  });

  it("enforces total refund limits, returns the original refund on retry and supports refunds outside shifts", () => {
    const id = receipt(150000);
    const refund = (amount: number, key: string) =>
      service.createRefund(id, amount, "Trả món", "An", "Bình", key);
    assert.equal(refund(30000, "before").shift_id, null);
    const shift = service.openShift("An", 200000);
    const paid = refund(80000, "request-1");
    assert.equal(paid.shift_id, shift.id);
    assert.equal(paid.approved_by, "Bình");
    assert.deepEqual(refund(80000, "request-1"), paid);
    assert.throws(() => refund(1, "request-1"), /nội dung khác/);
    assert.throws(() => refund(40001, "request-2"), /vượt quá/);
    assert.throws(() => refund(0, "request-3"), BadRequestException);
    assert.throws(
      () => service.createRefund("missing", 5, "Trả", "An", "Bình", "key"),
      /Không tìm thấy/,
    );
    assert.throws(
      () => service.createRefund(id, 5, "Trả", "An", " ", "key"),
      BadRequestException,
    );
    assert.equal(service.shiftSummary(shift.id).refund_total, 80000);
    assert.equal(refund(40000, "request-2").amount, 40000);
  });

  it("reconciles cash, requires explanations for variances and excludes later sales from a closed shift", () => {
    assert.throws(() => service.closeShift("An", 0), BadRequestException);
    receipt(99000, "2000-01-01 00:00:00");
    const first = service.openShift("An", 500000);
    const id = receipt(300000);
    receipt(300000);
    service.recordCashMovement("in", 150000, "Bổ sung", "An");
    service.recordCashMovement("out", 50000, "Mua đá", "An");
    service.createRefund(id, 40000, "Hoàn một phần", "An", "Bình", "key");
    const summary = service.shiftSummary(first.id);
    assert.deepEqual(
      [
        summary.cash_sales,
        summary.cash_in,
        summary.cash_out,
        summary.refund_total,
        summary.expected_cash,
      ],
      [600000, 150000, 50000, 40000, 1160000],
    );
    assert.throws(
      () => service.closeShift("An", 1150000, " "),
      /Cần ghi lý do khi tiền thực tế lệch quỹ dự kiến/,
    );
    assert.throws(
      () => service.closeShift("An", 1150000, 1),
      BadRequestException,
    );
    const closed = service.closeShift("An", 1150000, " Thiếu tiền thối ");
    assert.equal(closed.variance, -10000);
    assert.equal(closed.variance_note, "Thiếu tiền thối");
    assert.equal(closed.actual_cash, 1150000);
    assert.equal(closed.status, "closed");
    assert.equal(service.currentShift(), null);
    const next = service.openShift("Bình", 0);
    receipt(1000);
    assert.equal(service.shiftSummary(first.id).cash_sales, 600000);
    assert.equal(service.shiftSummary(next.id).cash_sales, 1000);
    assert.equal(service.closeShift("Bình", 1000).variance, 0);
  });
});
