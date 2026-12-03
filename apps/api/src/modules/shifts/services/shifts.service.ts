import { BadRequestException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { ShiftsRepository } from "../repositories/shifts.repository";

import { Refund, Shift } from "../types/shifts.types";

function required(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim())
    throw new BadRequestException(`${label} không được để trống.`);
  return value.trim();
}

function cash(value: unknown, label: string, minimum = 0) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum
  ) {
    throw new BadRequestException(`${label} phải là số nguyên >= ${minimum}.`);
  }
  return value;
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly repository: ShiftsRepository,
    private readonly uow: UnitOfWork,
  ) {}

  currentShift(): Shift | null {
    return this.repository.currentShift() ?? null;
  }

  openShift(openedBy: unknown, openingCash: unknown) {
    const staff = required(openedBy, "Nhân viên mở ca");
    const opening = cash(openingCash, "Tiền đầu ca");
    return this.uow.transaction(() => {
      if (this.currentShift())
        throw new BadRequestException("Đã có ca đang mở.");
      const id = randomUUID();
      this.repository.insertShift(id, staff, opening);
      this.repository.markOpeningBoundary(id);
      return this.repository.shiftById(id)!;
    });
  }

  recordCashMovement(
    kind: unknown,
    amount: unknown,
    reason: unknown,
    createdBy: unknown,
  ) {
    return this.uow.transaction(() => {
      const shift = this.currentShift();
      if (!shift) throw new BadRequestException("Chưa có ca nào đang mở.");
      if (kind !== "in" && kind !== "out")
        throw new BadRequestException(
          "Loại giao dịch quỹ phải là 'in' hoặc 'out'.",
        );
      const id = randomUUID();
      this.repository.insertMovement(
        id,
        shift.id,
        kind,
        cash(amount, "Số tiền", 1),
        required(reason, "Lý do"),
        required(createdBy, "Người tạo"),
      );
      return this.repository.movementById(id)!;
    });
  }

  createRefund(
    receiptId: unknown,
    amount: unknown,
    reason: unknown,
    requestedBy: unknown,
    approvedBy: unknown,
    requestId: unknown,
  ): Refund {
    const key = required(requestId, "Mã yêu cầu");
    return this.uow.transaction(() => {
      const existing = this.repository.refundByKey(key);
      const receipt = required(receiptId, "Mã hóa đơn");
      const sum = cash(amount, "Số tiền hoàn", 1);
      const note = required(reason, "Lý do hoàn tiền");
      const requester = required(requestedBy, "Người yêu cầu");
      const approver = required(approvedBy, "Người duyệt");
      if (existing) {
        if (existing.receipt_id !== receipt || existing.amount !== sum ||
            existing.reason !== note || existing.requested_by !== requester ||
            existing.approved_by !== approver)
          throw new BadRequestException("Mã yêu cầu hoàn tiền đã dùng cho nội dung khác.");
        return existing;
      }
      const original = this.repository.receiptTotal(receipt);
      if (!original) throw new BadRequestException("Không tìm thấy hóa đơn.");
      const prior = this.repository.refundedTotal(receipt)!;
      if (sum > original.total - prior.amount)
        throw new BadRequestException(
          "Tổng tiền hoàn vượt quá giá trị hóa đơn.",
        );
      const id = randomUUID();
      this.repository.insertRefund(
        id,
        receipt,
        this.currentShift()?.id ?? null,
        sum,
        note,
        requester,
        approver,
        key,
      );
      return this.repository.refundById(id)!;
    });
  }

  shiftSummary(id: string) {
    const shift = this.repository.shiftById(id);
    if (!shift) throw new BadRequestException("Không tìm thấy ca làm việc.");
    const transactions = this.repository.shiftTotals(id)!;
    const expected =
      shift.opening_cash +
      transactions.cash_sales +
      transactions.cash_in -
      transactions.cash_out -
      transactions.refund_total;
    return { ...shift, ...transactions, expected_cash: expected };
  }

  closeShift(
    closedBy: unknown,
    actualCash: unknown,
    varianceNote: unknown = "",
  ) {
    return this.uow.transaction(() => {
      const shift = this.currentShift();
      if (!shift) throw new BadRequestException("Chưa có ca nào đang mở.");
      const staff = required(closedBy, "Nhân viên đóng ca");
      const actual = cash(actualCash, "Tiền thực tế");
      const note = varianceNote ?? "";
      if (typeof note !== "string")
        throw new BadRequestException(
          "Ghi chú chênh lệch phải là chuỗi ký tự.",
        );
      const expected = this.shiftSummary(shift.id).expected_cash;
      const variance = actual - expected;
      if (variance !== 0 && !note.trim())
        throw new BadRequestException(
          "Cần ghi lý do khi tiền thực tế lệch quỹ dự kiến",
        );
      this.repository.closeShift(
        staff,
        actual,
        expected,
        variance,
        note.trim(),
        shift.id,
      );
      this.repository.markClosingBoundary(shift.id);
      return this.shiftSummary(shift.id);
    });
  }
}
