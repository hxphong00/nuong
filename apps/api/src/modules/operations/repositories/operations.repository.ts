import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import {
  Receipt,
  ItemSummary,
  NewReceipt,
  Campaign,
  Redemption,
} from "../types/operations.types";

@Injectable()
export class OperationsRepository {
  constructor(private readonly db: DatabaseService) {}

  receiptBySession(sessionId: string) {
    return this.db.get<Receipt>(
      "SELECT * FROM receipts WHERE session_id=?",
      sessionId,
    );
  }

  sessionStatus(sessionId: string) {
    return this.db.get<{ status: string }>(
      "SELECT status FROM sessions WHERE id=?",
      sessionId,
    );
  }

  saleLines(sessionId: string) {
    return this.db.all<ItemSummary>(
      `
      SELECT i.product_id, i.name, i.price, SUM(i.qty) AS qty
      FROM orders o JOIN order_items i ON i.order_id=o.id
      WHERE o.session_id=? AND o.status != 'cancelled'
      GROUP BY i.product_id,i.name,i.price`,
      sessionId,
    );
  }

  ensureMember(member: string) {
    this.db.run(
      "INSERT INTO members(code) VALUES (?) ON CONFLICT(code) DO NOTHING",
      member,
    );
  }

  insertReceipt(receipt: NewReceipt, lines: ItemSummary[]) {
    this.db.run(
      `INSERT INTO receipts(id,session_id,subtotal,discount,total,member,voucher,points_earned)
       VALUES (?,?,?,?,?,?,?,?)`,
      receipt.id,
      receipt.session_id,
      receipt.subtotal,
      receipt.discount,
      receipt.total,
      receipt.member,
      receipt.voucher,
      receipt.points_earned,
    );
    for (const line of lines) {
      this.db.run(
        "INSERT INTO receipt_items(receipt_id,product_id,name,price,qty) VALUES (?,?,?,?,?)",
        receipt.id,
        line.product_id,
        line.name,
        line.price,
        line.qty,
      );
    }
  }

  closeSession(sessionId: string) {
    this.db.run("UPDATE sessions SET status='closed' WHERE id=?", sessionId);
  }

  receiptById(receiptId: string) {
    return this.db.get<Receipt>("SELECT * FROM receipts WHERE id=?", receiptId);
  }

  activeCampaign(voucher: string) {
    return this.db.get<Campaign>(
      "SELECT * FROM vouchers WHERE code=? AND active=1",
      voucher,
    );
  }

  rewardOwner(voucher: string) {
    return this.db.get<{ member: string }>(
      "SELECT member FROM point_redemptions WHERE voucher=?",
      voucher,
    );
  }

  voucherUseCount(voucher: string) {
    return this.db.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM receipts WHERE voucher=?",
      voucher,
    );
  }

  receiptTotals() {
    return this.db.get<{
      receipt_count: number;
      subtotal: number;
      discount: number;
      total: number;
      points_earned: number;
      refund_total: number;
    }>(`
      SELECT COUNT(*) AS receipt_count, COALESCE(SUM(subtotal),0) AS subtotal,
             COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(total),0) AS total,
             COALESCE(SUM(points_earned),0) AS points_earned,
             (SELECT COALESCE(SUM(amount),0) FROM refunds) AS refund_total FROM receipts`);
  }

  topItems() {
    return this.db.all<{
      product_id: string;
      name: string;
      qty: number;
      amount: number;
    }>(`
      SELECT product_id,name,SUM(qty) AS qty,SUM(price*qty) AS amount FROM receipt_items
      GROUP BY product_id,name ORDER BY qty DESC, amount DESC, product_id,name LIMIT 10`);
  }

  memberBalance(code: string | null) {
    return this.db.get<{ code: string; points: number }>(
      `
      SELECT m.code,
        COALESCE((SELECT SUM(points_earned) FROM receipts WHERE member=m.code),0)
        - COALESCE((SELECT SUM(points_spent) FROM point_redemptions WHERE member=m.code),0) AS points
      FROM members m WHERE m.code=?`,
      code,
    );
  }

  redemptionByKey(requestKey: string) {
    return this.db.get<Redemption>(
      "SELECT * FROM point_redemptions WHERE request_key=?",
      requestKey,
    );
  }

  insertRewardVoucher(voucher: string, discount: number, minimum: number) {
    this.db.run(
      "INSERT INTO vouchers(code,discount,minimum,max_uses) VALUES (?,?,?,1)",
      voucher,
      discount,
      minimum,
    );
  }

  insertRedemption(
    requestKey: string,
    member: string | null,
    voucher: string,
    points: number,
  ) {
    this.db.run(
      "INSERT INTO point_redemptions(request_key,member,voucher,points_spent) VALUES (?,?,?,?)",
      requestKey,
      member,
      voucher,
      points,
    );
  }

  rewardHistory(member: string) {
    return this.db.all<{
      voucher: string;
      points_spent: number;
      issued_at: string;
      discount: number;
      minimum: number;
      receipt_id: string | null;
    }>(
      `
      SELECT p.voucher,p.points_spent,p.issued_at,v.discount,v.minimum,r.id AS receipt_id
      FROM point_redemptions p JOIN vouchers v ON v.code=p.voucher
      LEFT JOIN receipts r ON r.voucher=p.voucher WHERE p.member=? ORDER BY p.rowid DESC`,
      member,
    );
  }
}
