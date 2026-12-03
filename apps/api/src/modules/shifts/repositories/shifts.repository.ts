import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { Shift, CashMovement, Refund } from "../types/shifts.types";

@Injectable()
export class ShiftsRepository {
  constructor(private readonly db: DatabaseService) {}

  currentShift() {
    return this.db.get<Shift>("SELECT * FROM shifts WHERE status='open'");
  }

  insertShift(id: string, staff: string, opening: number) {
    this.db.run(
      `INSERT INTO shifts(id,opened_by,opened_at,opening_cash,status)
                   VALUES (?,?,CURRENT_TIMESTAMP,?,'open')`,
      id,
      staff,
      opening,
    );
  }

  markOpeningBoundary(id: string) {
    this.db.run(
      `INSERT INTO shift_receipt_bounds(shift_id,opening_rowid)
                   SELECT ?,COALESCE(MAX(rowid),0) FROM receipts`,
      id,
    );
  }

  shiftById(id: string) {
    return this.db.get<Shift>("SELECT * FROM shifts WHERE id=?", id);
  }

  insertMovement(
    id: string,
    shiftId: string,
    kind: string,
    amount: number,
    reason: string,
    createdBy: string,
  ) {
    this.db.run(
      `INSERT INTO cash_movements(id,shift_id,kind,amount,reason,created_by,created_at)
                   VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
      id,
      shiftId,
      kind,
      amount,
      reason,
      createdBy,
    );
  }

  movementById(id: string) {
    return this.db.get<CashMovement>(
      "SELECT * FROM cash_movements WHERE id=?",
      id,
    );
  }

  refundByKey(key: string) {
    return this.db.get<Refund>("SELECT * FROM refunds WHERE request_id=?", key);
  }

  receiptTotal(receiptId: string) {
    return this.db.get<{ total: number }>(
      "SELECT total FROM receipts WHERE id=?",
      receiptId,
    );
  }

  refundedTotal(receiptId: string) {
    return this.db.get<{ amount: number }>(
      "SELECT COALESCE(SUM(amount),0) AS amount FROM refunds WHERE receipt_id=?",
      receiptId,
    );
  }

  insertRefund(
    id: string,
    receiptId: string,
    shiftId: string | null,
    amount: number,
    reason: string,
    requestedBy: string,
    approvedBy: string,
    requestKey: string,
  ) {
    this.db.run(
      `INSERT INTO refunds(id,receipt_id,shift_id,amount,reason,requested_by,approved_by,request_id,created_at)
                   VALUES (?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
      id,
      receiptId,
      shiftId,
      amount,
      reason,
      requestedBy,
      approvedBy,
      requestKey,
    );
  }

  refundById(id: string) {
    return this.db.get<Refund>("SELECT * FROM refunds WHERE id=?", id);
  }

  shiftTotals(id: string) {
    return this.db.get<{
      cash_sales: number;
      cash_in: number;
      cash_out: number;
      refund_total: number;
    }>(
      `
      SELECT (SELECT COALESCE(SUM(r.total),0) FROM receipts r
                WHERE r.method='cash' AND r.paid_at>=s.opened_at AND (s.closed_at IS NULL OR r.paid_at<=s.closed_at)
                  AND (b.opening_rowid IS NULL OR r.rowid>b.opening_rowid)
                  AND (b.closing_rowid IS NULL OR r.rowid<=b.closing_rowid)) AS cash_sales,
             (SELECT COALESCE(SUM(amount),0) FROM cash_movements WHERE shift_id=s.id AND kind='in') AS cash_in,
             (SELECT COALESCE(SUM(amount),0) FROM cash_movements WHERE shift_id=s.id AND kind='out') AS cash_out,
             (SELECT COALESCE(SUM(amount),0) FROM refunds WHERE shift_id=s.id) AS refund_total
      FROM shifts s LEFT JOIN shift_receipt_bounds b ON b.shift_id=s.id WHERE s.id=?`,
      id,
    );
  }

  closeShift(
    staff: string,
    actual: number,
    expected: number,
    variance: number,
    varianceNote: string,
    shiftId: string,
  ) {
    this.db.run(
      `UPDATE shifts SET status='closed',closed_by=?,closed_at=CURRENT_TIMESTAMP,actual_cash=?,
                   expected_cash=?,variance=?,variance_note=? WHERE id=?`,
      staff,
      actual,
      expected,
      variance,
      varianceNote,
      shiftId,
    );
  }

  markClosingBoundary(shiftId: string) {
    this.db.run(
      "UPDATE shift_receipt_bounds SET closing_rowid=(SELECT COALESCE(MAX(rowid),0) FROM receipts) WHERE shift_id=?",
      shiftId,
    );
  }
}
