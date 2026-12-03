import "reflect-metadata";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../../../app.module";
import { ApiExceptionFilter } from "../../../../common/filters/api-exception.filter";
import { DatabaseService } from "../../../../infrastructure/database/database.service";

test("public fixed QR HTTP enters a closed table without credentials and returns a working menu token", async () => {
  const oldPath = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = ":memory:";
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    const db = app.get(DatabaseService);
    const enter = (body: unknown) => fetch(base + "/api/table/enter", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const before = db.get<{ n: number }>("SELECT total_changes() AS n")!.n;
    for (const body of [{ table: "UNKNOWN" }, { table: "" }, {}, { table: "B01", guests: 2 }])
      assert.equal((await enter(body)).status, 400);
    assert.equal(db.get("SELECT total_changes() AS n")?.n, before);
    const first = await enter({ table: "B01" });
    assert.equal(first.status, 200);
    const { token } = await first.json() as { token: string };
    assert.equal(typeof token, "string");
    const guestStaffRequest = await fetch(base + "/api/staff/open", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ table: "B02", guests: 2 }),
    });
    assert.equal(guestStaffRequest.status, 401);
    assert.equal(db.get("SELECT COUNT(*) n FROM sessions WHERE table_id='B02'")?.n, 0);
    const second = await enter({ table: "B01" });
    assert.deepEqual(await second.json(), { token });
    const menu = await fetch(base + "/api/menu", { headers: { "X-Table-Token": token } });
    assert.equal(menu.status, 200);
    const result = await menu.json() as { table: string; menu: { id: string; price: number }[] };
    assert.equal(result.table, "B01");
    assert.equal(result.menu.find(p => p.id === "beef")?.price, 89000);
    const order = await fetch(base + "/api/order", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Table-Token": token },
      body: JSON.stringify({ items: { beef: 1 }, prices: { beef: 89000 }, key: "fixed-qr-order-1", note: "Ít sốt" }),
    });
    assert.equal(order.status, 200);
    assert.equal(db.get("SELECT COUNT(*) n FROM orders")?.n, 1);
    const firstOrder = await order.json() as { id: string };
    const repeatBody = { items: { beef: 1 }, prices: { beef: 89000 }, key: "fixed-qr-order-2", note: "Ít sốt" };
    const repeatOrder = (body: unknown) => fetch(base + "/api/order", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Table-Token": token },
      body: JSON.stringify(body),
    });
    const changes = db.get("SELECT total_changes() n")?.n;
    const repeat = await repeatOrder(repeatBody);
    assert.equal(repeat.status, 409);
    const conflict = await repeat.json() as { error: string; code: string; recentOrderIds: string[]; recentItems: { productId: string; orderId: string; qty: number }[] };
    assert.equal(conflict.code, "RECENT_ORDER_CONFIRMATION");
    assert.match(conflict.error, /một phút/);
    assert.deepEqual(conflict.recentOrderIds, [firstOrder.id]);
    assert.equal(conflict.recentItems[0].productId, "beef");
    assert.equal(conflict.recentItems[0].orderId, firstOrder.id);
    assert.equal(conflict.recentItems[0].qty, 1);
    assert.equal(db.get("SELECT total_changes() n")?.n, changes);
    const accepted = await repeatOrder({ ...repeatBody, confirmRecentOrderIds: conflict.recentOrderIds });
    assert.equal(accepted.status, 200);
    const acceptedResult = await accepted.json();
    const replay = await repeatOrder(repeatBody);
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), acceptedResult);
    assert.equal(db.get("SELECT COUNT(*) n FROM orders")?.n, 2);
    assert.equal(db.get("SELECT COUNT(*) n FROM jobs")?.n, 2);
  } finally {
    await app.close();
    if (oldPath === undefined) delete process.env.DATABASE_PATH; else process.env.DATABASE_PATH = oldPath;
  }
});

test("concurrent scans from separate database connections reuse one open session and token", async () => {
  const folder = mkdtempSync(join(tmpdir(), "nuong-table-enter-"));
  const path = join(folder, "restaurant.sqlite3");
  const db = new DatabaseService(path);
  const barrier = new SharedArrayBuffer(4);
  const workers: Worker[] = [];
  let ready = 0;
  try {
    const results = await Promise.all(Array.from({ length: 4 }, () => new Promise<{ token: string }>((resolve, reject) => {
      const worker = new Worker(`
        require('reflect-metadata');
        const { parentPort, workerData } = require('node:worker_threads');
        const db = new (require(workerData.database).DatabaseService)(workerData.path);
        const uow = new (require(workerData.uow).UnitOfWork)(db);
        const stations = new (require(workerData.stations).StationsService)(new (require(workerData.stationRepo).StationsRepository)(db), uow);
        const dining = new (require(workerData.dining).DiningService)(new (require(workerData.repo).DiningRepository)(db), uow, stations);
        parentPort.postMessage({ ready: true });
        Atomics.wait(new Int32Array(workerData.barrier), 0, 0);
        try { parentPort.postMessage({ result: dining.enter({ table: 'B01' }) }); }
        finally { db.onModuleDestroy(); }
      `, {
        eval: true,
        workerData: {
          path, barrier,
          database: require.resolve("../../../../infrastructure/database/database.service"),
          uow: require.resolve("../../../../infrastructure/database/unit-of-work.service"),
          dining: require.resolve("../../services/dining.service"),
          repo: require.resolve("../../repositories/dining.repository"),
          stations: require.resolve("../../../stations/services/stations.service"),
          stationRepo: require.resolve("../../../stations/repositories/stations.repository"),
        },
      });
      workers.push(worker);
      worker.on("error", reject);
      worker.on("exit", code => { if (code !== 0) reject(new Error("Scan worker exited " + code)); });
      worker.on("message", message => {
        if (message.ready) {
          ready++;
          if (ready === 4) {
            Atomics.store(new Int32Array(barrier), 0, 1);
            Atomics.notify(new Int32Array(barrier), 0, 4);
          }
        } else resolve(message.result);
      });
    })));
    assert.ok(results[0].token);
    assert.equal(new Set(results.map(result => result.token)).size, 1);
    assert.equal(db.get("SELECT COUNT(*) n FROM sessions WHERE table_id='B01'")?.n, 1);
    assert.equal(db.get("SELECT COUNT(*) n FROM buffet_sessions")?.n, 0);
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
    db.onModuleDestroy();
    rmSync(folder, { recursive: true, force: true });
  }
});
