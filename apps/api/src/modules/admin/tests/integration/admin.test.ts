import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { OperationsRepository } from "../../../operations/repositories/operations.repository";
import { AdminRepository } from "../../../admin/repositories/admin.repository";
import { meal } from "../../../operations/tests/fixtures/meal.fixture";
import "reflect-metadata";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { AdminService } from "../../../admin/services/admin.service";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { OperationsService } from "../../../operations/services/operations.service";

import {
  productSchema,
  updateProductSchema,
  receiptListSchema,
} from "../../dto/admin.dto";

describe("Administrative catalog and receipts", () => {
  let db: DatabaseService;
  let operations: OperationsService;
  let admin: AdminService;
  const pay = (id: string, member?: unknown, voucher?: unknown) =>
    db.transaction(() => operations.checkout(id, member, voucher));

  beforeEach(() => {
    db = new DatabaseService(":memory:");
    operations = new OperationsService(
      new OperationsRepository(db),
      new UnitOfWork(db),
    );
    admin = new AdminService(
      new AdminRepository(db),
      operations,
      new UnitOfWork(db),
    );
    meal(db, "B99");
  });
  afterEach(() => db.onModuleDestroy());

  it("validates catalog edits and campaign changes while retaining issued receipt prices", () => {
    const product = {
      name: "Nấm",
      category: "Rau",
      description: "",
      price: 39000,
      available: true,
    };
    const created = admin.createProduct(product);
    assert.ok(created && "id" in created);
    assert.equal(
      productSchema.safeParse({ ...product, price: true }).success,
      false,
    );
    assert.equal(
      productSchema.safeParse({ ...product, available: 1 }).success,
      false,
    );
    assert.equal(
      updateProductSchema.safeParse({ ...product, name: " ", id: created.id })
        .success,
      false,
    );
    assert.throws(
      () => admin.updateProduct({ ...product, id: "missing" }),
      BadRequestException,
    );
    const campaign = {
      code: "gg-test",
      discount: 1000,
      minimum: 0,
      max_uses: 2,
      active: true,
    };
    admin.createVoucher(campaign);
    assert.throws(
      () => admin.createVoucher({ ...campaign, code: "GG-TEST" }),
      /đã tồn tại/,
    );
    db.run(
      "UPDATE order_items SET product_id=?,name='Nấm',price=39000 WHERE order_id='B99'",
      created.id,
    );
    admin.updateProduct({
      ...product,
      id: created.id,
      name: "Nấm mới",
      price: 49000,
      available: false,
    });
    const paid = pay("B99", undefined, "GG-TEST");
    assert.equal(paid.points_earned, 0);
    assert.equal(paid.total, 77000);
    const detail = admin.receipt(paid.id);
    assert.ok(detail && "items" in detail && detail.items);
    assert.equal(detail.items[0].name, "Nấm");
    meal(db, "B98");
    pay("B98", "TV01", "GG-TEST");
    assert.throws(
      () => admin.updateVoucher({ ...campaign, max_uses: 1 }),
      /2 lượt/,
    );
    meal(db, "B97");
    assert.throws(() => pay("B97", null, "gg-test"), /hết lượt/);
    admin.updateVoucher({ ...campaign, max_uses: 3, active: false });
    assert.throws(() => pay("B97", null, "gg-test"), /đã tắt/);
    admin.updateVoucher({ ...campaign, max_uses: 3, discount: 2500 });
    assert.equal(pay("B97", null, "gg-test").discount, 2500);
    for (const q of [paid.id, "b99"]) {
      const result = admin.listReceipts({ q });
      assert.ok(
        result && "receipts" in result && result.receipts[0].id === paid.id,
      );
    }
    const byMember = admin.listReceipts({ q: "tv01" });
    assert.ok(
      byMember &&
        "receipts" in byMember &&
        byMember.receipts[0].session_id === "B98",
    );
    assert.throws(() => admin.receipt("missing"), BadRequestException);
  });

  it("paginates receipt history without repeats after intervening payments", () => {
    pay("B99");
    for (let i = 0; i < 25; i++) {
      meal(db, "H" + i);
      pay("H" + i);
    }
    const first = admin.listReceipts({});
    assert.ok(first && "receipts" in first && first.receipts.length === 25);
    meal(db, "new");
    pay("new");
    const next = admin.listReceipts({ before: String(first.next) });
    assert.ok(next && "receipts" in next && next.receipts.length === 1);
    assert.equal(next.next, null);
    assert.equal(next.receipts[0].session_id, "B99");
    assert.equal(receiptListSchema.safeParse({ before: "-1" }).success, false);
  });
});
