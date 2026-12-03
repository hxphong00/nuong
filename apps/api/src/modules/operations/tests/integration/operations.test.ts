import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { OperationsRepository } from "../../../operations/repositories/operations.repository";
import { AdminRepository } from "../../../admin/repositories/admin.repository";
import { meal } from "../../../operations/tests/fixtures/meal.fixture";
import "reflect-metadata";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Worker } from "node:worker_threads";
import { BadRequestException } from "@nestjs/common";
import { AdminService } from "../../../admin/services/admin.service";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { OperationsService } from "../../../operations/services/operations.service";
import { ShiftsService } from "../../../shifts/services/shifts.service";
import { ShiftsRepository } from "../../../shifts/repositories/shifts.repository";

describe("Cash settlement, loyalty and catalog", () => {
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

  it("reports refunds once without multiplying receipts or altering frozen sales", () => {
    const empty = operations.report();
    assert.equal(empty.refund_total, 0);
    assert.equal(empty.net_total, 0);
    const receipt = pay("B99", "TV01", "NUONG50");
    const shifts = new ShiftsService(new ShiftsRepository(db), new UnitOfWork(db));
    shifts.createRefund(receipt.id, 30000, "Trả món", "An", "Bình", "refund-report-01");
    shifts.createRefund(receipt.id, 20000, "Trả món", "An", "Bình", "refund-report-02");
    shifts.createRefund(receipt.id, 20000, "Trả món", "An", "Bình", "refund-report-02");
    const report = operations.report();
    assert.equal(report.receipt_count, 1);
    assert.equal(report.total, 250000);
    assert.equal(report.refund_total, 50000);
    assert.equal(report.net_total, 200000);
    assert.equal(report.top_items[0].amount, 300000);
  });

  it("freezes sale lines, excludes cancelled orders, rounds earned points and retries exactly once", () => {
    db.run(
      "INSERT INTO orders VALUES('cancel','B99','cancelled',CURRENT_TIMESTAMP,'other','fp','')",
    );
    db.run("INSERT INTO order_items VALUES('cancel','tea','Trà',99000,1)");
    const receipt = pay("B99", " tv01 ", "nuong50");
    assert.equal(receipt.subtotal, 300000);
    assert.equal(receipt.discount, 50000);
    assert.equal(receipt.total, 250000);
    assert.equal(receipt.method, "cash");
    assert.equal(receipt.member, "TV01");
    assert.equal(receipt.points_earned, 25);
    assert.deepEqual(pay("B99", "other"), receipt);
    db.run("UPDATE order_items SET name='Đã đổi',price=1");
    const report = operations.report();
    assert.equal(report.receipt_count, 1);
    assert.equal(report.top_items[0].amount, 300000);
    assert.equal(report.top_items[0].name, "Bò");
    meal(db, "B98", 19999, 1);
    assert.equal(pay("B98", "TV01").points_earned, 1);
    assert.equal(operations.memberBalance("TV01").points, 26);
  });

  it("rejects malformed codes, bad discounts and empty or closed sessions without recording payment", () => {
    meal(db, "B98", 299999, 1);
    assert.throws(() => pay("B98", null, "NUONG50"), /300.000/);
    assert.throws(() => pay("B99", [], null), BadRequestException);
    assert.throws(() => pay("B99", "T".repeat(33)), BadRequestException);
    assert.throws(() => pay("B99", null, "INVALID"), BadRequestException);
    db.run("UPDATE vouchers SET active=0");
    assert.throws(() => pay("B99", null, "NUONG50"), BadRequestException);
    assert.throws(() => pay("missing"), BadRequestException);
    db.run("UPDATE sessions SET status='closed' WHERE id='B99'");
    assert.throws(() => pay("B99"), BadRequestException);
    db.run("DELETE FROM order_items WHERE order_id='B98'");
    assert.throws(() => pay("B98"), BadRequestException);
    assert.throws(
      () => operations.memberBalance("missing"),
      BadRequestException,
    );
    assert.equal(operations.report().receipt_count, 0);
  });

  it("rolls back all partial writes when a receipt line cannot be stored", () => {
    db.connection.exec(
      "CREATE TRIGGER fail_line BEFORE INSERT ON receipt_items BEGIN SELECT RAISE(ABORT,'test failure'); END",
    );
    assert.throws(() => pay("B99", "TV01"), /test failure/);
    assert.equal(operations.report().receipt_count, 0);
    assert.equal(db.get("SELECT COUNT(*) AS n FROM members")?.n, 0);
    assert.equal(
      db.get("SELECT status FROM sessions WHERE id='B99'")?.status,
      "open",
    );
  });

  it("redeems a member voucher, protects ownership, and preserves the voucher during a quote", () => {
    pay("B99", "TV01", "NUONG50");
    const redeem = (member: string, key: string) =>
      db.transaction(() => operations.redeemPoints(member, key));
    const issued = redeem("TV01", "reward-key-1");
    assert.deepEqual(redeem("tv01", "reward-key-1"), issued);
    assert.throws(() => redeem("OTHER", "reward-key-1"), BadRequestException);
    assert.throws(() => redeem("TV01", "reward-key-2"), BadRequestException);
    assert.throws(() => redeem("TV01", ""), BadRequestException);
    assert.equal(operations.memberBalance("tv01").points, 5);
    assert.throws(
      () =>
        admin.updateVoucher({
          code: issued.voucher,
          discount: 10000,
          minimum: 0,
          max_uses: 100,
          active: true,
        }),
      /cá nhân/,
    );
    meal(db, "B98", 25000, 1);
    assert.throws(() => pay("B98", null, issued.voucher), /đúng mã/);
    assert.throws(() => pay("B98", "OTHER", issued.voucher), /đúng mã/);
    const quote = db.transaction(() =>
      db.preview(() => operations.checkout("B98", "tv01", issued.voucher)),
    );
    assert.equal(quote.total, 15000);
    assert.equal(operations.rewardHistory("tv01").history[0].receipt_id, null);
    assert.equal(operations.rewardHistory("tv01").points, 5);
    const paid = pay("B98", "tv01", issued.voucher);
    assert.equal(
      operations.rewardHistory("tv01").history[0].receipt_id,
      paid.id,
    );
    assert.equal(operations.memberBalance("tv01").points, 6);
    meal(db, "B97");
    assert.throws(() => pay("B97", "TV01", issued.voucher), /hết lượt/);
    const catalog = admin.catalog();
    assert.ok(
      catalog &&
        "vouchers" in catalog &&
        catalog.vouchers &&
        !catalog.vouchers.some((v) => v.code === issued.voucher),
    );
  });
});

// Separate worker threads and database connections exercise the same locking used by independent tills.
it("serializes simultaneous voucher use, payment retries and point redemptions", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nuong-ops-"));
  const path = join(dir, "shop.db");
  const db = new DatabaseService(path);
  async function race(action: string, inputs: string[]) {
    const barrier = new SharedArrayBuffer(4);
    return Promise.all(
      inputs.map(
        (input) =>
          new Promise<{ id?: string; error?: string }>((resolve, reject) => {
            const worker = new Worker(
              `
        const { parentPort, workerData } = require('node:worker_threads');
        const { path, dbModule, operationsModule, action, input, barrier } = workerData;
        const db = new (require(dbModule).DatabaseService)(path);
        const ops = new (require(operationsModule).OperationsService)(new (require(workerData.repoModule).OperationsRepository)(db),new (require(workerData.uowModule).UnitOfWork)(db));
        const gate = new Int32Array(barrier);
        if (Atomics.add(gate, 0, 1) === 0) Atomics.wait(gate, 0, 1, 5000);
        else Atomics.notify(gate, 0);
        try {
          const id = db.transaction(() => action === 'redeem'
            ? ops.redeemPoints('MEMBER', input).voucher
            : ops.checkout(input, action === 'retry' ? null : 'MEMBER', action === 'retry' ? null : 'NUONG50').id);
          parentPort.postMessage({id});
        } catch (error) { parentPort.postMessage({error: error.message}); }
        finally { db.onModuleDestroy(); }
      `,
              {
                eval: true,
                workerData: {
                  path,
                  dbModule: require.resolve(
                    "../../../../infrastructure/database/database.service",
                  ),
                  repoModule: require.resolve(
                    "../../repositories/operations.repository",
                  ),
                  uowModule: require.resolve(
                    "../../../../infrastructure/database/unit-of-work.service",
                  ),
                  operationsModule: require.resolve(
                    "../../../operations/services/operations.service",
                  ),
                  action,
                  input,
                  barrier,
                },
              },
            );
            worker.once("message", resolve);
            worker.once("error", reject);
          }),
      ),
    );
  }
  try {
    meal(db, "B99");
    meal(db, "B98");
    meal(db, "B97");
    db.run("UPDATE vouchers SET max_uses=1");
    const used = await race("voucher", ["B99", "B98"]);
    assert.equal(used.filter((r) => r.id).length, 1);
    assert.ok(used.some((r) => r.error?.includes("hết lượt")));
    const redeemed = await race("redeem", ["request-key-1", "request-key-2"]);
    assert.equal(redeemed.filter((r) => r.id).length, 1);
    assert.equal(
      new OperationsService(
        new OperationsRepository(db),
        new UnitOfWork(db),
      ).memberBalance("member").points,
      5,
    );
    const retried = await race("retry", ["B97", "B97"]);
    assert.ok(retried[0].id);
    assert.equal(retried[0].id, retried[1].id);
  } finally {
    db.onModuleDestroy();
    rmSync(dir, { recursive: true, force: true });
  }
});
