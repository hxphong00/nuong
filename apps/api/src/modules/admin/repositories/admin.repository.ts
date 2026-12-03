import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { Receipt } from "../../operations/types/operations.types";
import { CatalogProduct, VoucherCampaign } from "../types/catalog.types";

@Injectable()
export class AdminRepository {
  constructor(private readonly db: DatabaseService) {}

  products() {
    return this.db.all("SELECT * FROM products ORDER BY category,name,id");
  }
  campaigns() {
    return this.db
      .all(`SELECT v.*,COUNT(r.id) AS used FROM vouchers v LEFT JOIN receipts r ON r.voucher=v.code
      WHERE NOT EXISTS(SELECT 1 FROM point_redemptions p WHERE p.voucher=v.code)
      GROUP BY v.code ORDER BY v.code`);
  }
  createProduct(id: string, p: CatalogProduct) {
    this.db.run(
      "INSERT INTO products(id,name,category,description,price,available) VALUES(?,?,?,?,?,?)",
      id,
      p.name,
      p.category,
      p.description,
      p.price,
      Number(p.available),
    );
  }
  updateProduct(id: string, p: CatalogProduct) {
    return !!this.db.run(
      "UPDATE products SET name=?,category=?,description=?,price=?,available=? WHERE id=?",
      p.name,
      p.category,
      p.description,
      p.price,
      Number(p.available),
      id,
    ).changes;
  }
  isPersonalVoucher(code: string) {
    return !!this.db.get(
      "SELECT 1 FROM point_redemptions WHERE voucher=?",
      code,
    );
  }
  voucherUses(code: string) {
    return this.db.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM receipts WHERE voucher=?",
      code,
    )!.count;
  }
  createCampaign(v: VoucherCampaign) {
    return !!this.db.run(
      `INSERT INTO vouchers(code,discount,minimum,max_uses,active) VALUES(?,?,?,?,?)
      ON CONFLICT(code) DO NOTHING`,
      v.code,
      v.discount,
      v.minimum,
      v.max_uses,
      Number(v.active),
    ).changes;
  }
  updateCampaign(v: VoucherCampaign) {
    return !!this.db.run(
      "UPDATE vouchers SET discount=?,minimum=?,max_uses=?,active=? WHERE code=?",
      v.discount,
      v.minimum,
      v.max_uses,
      Number(v.active),
      v.code,
    ).changes;
  }
  receipt(id: string) {
    return this.db.get<Receipt & { table_id: string }>(
      `SELECT r.*,s.table_id FROM receipts r
      JOIN sessions s ON s.id=r.session_id WHERE r.id=?`,
      id,
    );
  }
  receiptItems(id: string) {
    return this.db.all(
      "SELECT name,qty,price FROM receipt_items WHERE receipt_id=? ORDER BY name,price",
      id,
    );
  }
  searchReceipts(term: string, before: string, limit: number) {
    return this.db.all<Receipt & { cursor: number; table_id: string }>(
      `
      SELECT r.rowid AS cursor,r.*,s.table_id FROM receipts r JOIN sessions s ON s.id=r.session_id
      WHERE r.rowid < CAST(? AS INTEGER) AND (?='' OR r.id=? OR s.table_id=? OR r.member=?)
      ORDER BY r.rowid DESC LIMIT ?`,
      before,
      term,
      term.toLowerCase(),
      term.toUpperCase(),
      term.toUpperCase(),
      limit,
    );
  }
}
