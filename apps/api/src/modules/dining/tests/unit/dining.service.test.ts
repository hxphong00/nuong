import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { DiningService } from "../../services/dining.service";
import { DiningRepository } from "../../repositories/dining.repository";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { orderFingerprint } from "../../utils/order-fingerprint.util";
import { StationsService } from "../../../stations/services/stations.service";

const stations = {} as StationsService;

const transaction = { transaction: <T>(fn: () => T) => fn() } as UnitOfWork;
const product = {
  id: "beef",
  name: "Bò",
  price: 89000,
  available: 1,
  category: "Thịt",
  description: "",
};
test("buffet includes configured dishes but preserves surcharge on drinks", () => {
  const repo = {
    hasBuffet: () => true,
    products: () => [product, { ...product, id: "tea", price: 25000 }],
  };
  const service = new DiningService(
    repo as unknown as DiningRepository,
    transaction,
    stations,
  );
  assert.deepEqual(
    service.menu("visit").map((p) => [p.id, p.price, p.included]),
    [
      ["beef", 0, true],
      ["tea", 25000, false],
    ],
  );
});
test("closed sessions are rejected before any order persistence", () => {
  const service = new DiningService(
    {
      sessionByToken: () => ({ status: "closed" }),
    } as unknown as DiningRepository,
    transaction,
    stations,
  );
  assert.throws(
    () =>
      service.order("old", {
        items: { beef: 1 },
        prices: { beef: 89000 },
        key: "repeat-visit",
        note: "",
      }),
    /Phiên bàn đã đóng/,
  );
});
test("successful replay returns original id without creating a second order or print", () => {
  const payload = {
    items: { beef: 1 },
    prices: { beef: 89000 },
    key: "repeat-visit",
    note: "",
  };
  const repo = {
    sessionByToken: () => ({ id: "visit", status: "open" }),
    previousOrder: () => ({
      id: "original",
      fingerprint: orderFingerprint(payload.items, payload.note),
    }),
  };
  const service = new DiningService(
    repo as unknown as DiningRepository,
    transaction,
    stations,
  );
  assert.deepEqual(service.order("token", payload), { id: "original" });
  assert.throws(
    () => service.order("token", { ...payload, note: "Khác" }),
    /đã được sử dụng/,
  );
});
test("stale prices never enqueue a preparation slip", () => {
  let queued = false;
  const repo = {
    sessionByToken: () => ({ id: "visit", status: "open" }),
    previousOrder: () => undefined,
    hasBuffet: () => false,
    products: () => [product],
    createOrder: () => {},
    enqueuePrint: () => {
      queued = true;
    },
  };
  const service = new DiningService(
    repo as unknown as DiningRepository,
    transaction,
    stations,
  );
  assert.throws(
    () =>
      service.order("token", {
        items: { beef: 1 },
        prices: { beef: 1 },
        key: "repeat-visit",
        note: "",
      }),
    /Giá món vừa thay đổi/,
  );
  assert.equal(queued, false);
});
