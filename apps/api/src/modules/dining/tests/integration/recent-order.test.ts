import "reflect-metadata";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { DiningService } from "../../services/dining.service";
import { DiningRepository } from "../../repositories/dining.repository";
import { StationsService } from "../../../stations/services/stations.service";
import { StationsRepository } from "../../../stations/repositories/stations.repository";

let db: DatabaseService;
let dining: DiningService;
let token: string;
const payload = { items: { beef: 2 }, prices: { beef: 89000 }, note: "Ít sốt", key: "first-order" };
const now = Date.parse("2026-12-03T02:00:00.000Z");
function confirmation(work: () => unknown) {
  try { work(); } catch (error) {
    assert.ok(error instanceof ConflictException);
    const response = error.getResponse() as { code: string; recentOrderIds: string[]; recentItems: { productId: string; name: string; qty: number; secondsAgo: number; orderId: string }[] };
    assert.equal(error.getStatus(), 409);
    assert.equal(response.code, "RECENT_ORDER_CONFIRMATION");
    return response;
  }
  assert.fail("Expected a recent-order confirmation");
}

beforeEach(() => {
  db = new DatabaseService(":memory:");
  const uow = new UnitOfWork(db);
  dining = new DiningService(new DiningRepository(db), uow, new StationsService(new StationsRepository(db), uow));
  token = dining.enter({ table: "B01" }).token;
});
afterEach(() => db.onModuleDestroy());

test("59.999 seconds requires confirmation while exactly 60 seconds does not", context => {
  context.mock.timers.enable({ apis: ["Date"], now });
  const first = dining.order(token, payload);
  context.mock.timers.setTime(now + 59999);
  const conflict = confirmation(() => dining.order(token, { ...payload, key: "second-order" }));
  assert.deepEqual(conflict.recentOrderIds, [first.id]);
  assert.deepEqual(conflict.recentItems, [{ productId: "beef", name: "Ba chỉ bò sốt lê", qty: 2, secondsAgo: 59, orderId: first.id }]);
  context.mock.timers.setTime(now + 60000);
  assert.ok(dining.order(token, { ...payload, key: "second-order" }).id);
});

test("different dishes or sessions and cancelled or future orders do not prompt", context => {
  context.mock.timers.enable({ apis: ["Date"], now });
  const first = dining.order(token, payload);
  assert.ok(dining.order(token, { items: { tea: 1 }, prices: { tea: 25000 }, note: "", key: "other-dish-order" }).id);
  const otherToken = dining.enter({ table: "B02" }).token;
  assert.ok(dining.order(otherToken, { ...payload, key: "other-session-order" }).id);
  db.run("UPDATE orders SET status='cancelled' WHERE id=?", first.id);
  const current = dining.order(token, { ...payload, key: "after-cancel-order" });
  db.run("UPDATE orders SET created_at=? WHERE id=?", new Date(now + 1).toISOString(), current.id);
  assert.ok(dining.order(token, { ...payload, key: "ignore-future-order" }).id);
});

test("buffet package charge is not a guest order requiring confirmation", context => {
  context.mock.timers.enable({ apis: ["Date"], now });
  dining.open({ table: "B02", guests: 2 });
  const buffetToken = dining.enter({ table: "B02" }).token;
  assert.ok(dining.order(buffetToken, { ...payload, prices: { beef: 0 } }).id);
});

test("cross-device acknowledgement covers specific prior orders and replay creates no duplicate", context => {
  context.mock.timers.enable({ apis: ["Date"], now });
  const first = dining.order(token, payload);
  const otherDeviceToken = dining.enter({ table: "B01" }).token;
  const secondPayload = { ...payload, key: "second-device-order" };
  const changes = () => db.get("SELECT total_changes() n")?.n;
  const before = changes();
  const prompted = confirmation(() => dining.order(otherDeviceToken, secondPayload));
  assert.deepEqual(prompted.recentOrderIds, [first.id]);
  assert.equal(changes(), before);
  const thirdDevice = dining.order(token, { ...payload, key: "third-device-order", confirmRecentOrderIds: prompted.recentOrderIds });
  const afterThird = changes();
  const refreshed = confirmation(() => dining.order(otherDeviceToken, { ...secondPayload, confirmRecentOrderIds: prompted.recentOrderIds }));
  assert.deepEqual(refreshed.recentOrderIds, [first.id, thirdDevice.id]);
  assert.equal(changes(), afterThird);
  const confirmed = dining.order(otherDeviceToken, { ...secondPayload, confirmRecentOrderIds: refreshed.recentOrderIds });
  assert.ok(confirmed.id);
  const afterConfirmed = changes();
  // Lost-response retry must use the original request key, regardless of confirmation metadata.
  assert.deepEqual(dining.order(otherDeviceToken, secondPayload), confirmed);
  assert.deepEqual(dining.order(otherDeviceToken, { ...secondPayload, confirmRecentOrderIds: [] }), confirmed);
  assert.equal(changes(), afterConfirmed);
  assert.equal(db.get("SELECT COUNT(*) n FROM orders")?.n, 3);
  assert.equal(db.get("SELECT COUNT(*) n FROM jobs")?.n, 3);
});

test("confirming a recent order cannot bypass price, availability or basket-key checks", context => {
  context.mock.timers.enable({ apis: ["Date"], now });
  const first = dining.order(token, payload);
  const next = { ...payload, key: "confirmed-order", confirmRecentOrderIds: [first.id] };
  assert.throws(() => dining.order(token, { ...next, prices: { beef: 1 } }), /Giá món/);
  db.run("UPDATE products SET available=0 WHERE id='beef'");
  assert.throws(() => dining.order(token, next), /Món đã hết/);
  assert.throws(() => dining.order(token, { ...payload, note: "Changed", confirmRecentOrderIds: [first.id] }), BadRequestException);
  assert.equal(db.get("SELECT COUNT(*) n FROM orders")?.n, 1);
});
