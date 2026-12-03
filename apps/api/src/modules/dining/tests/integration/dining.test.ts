import "reflect-metadata";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createHash } from "node:crypto";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DiningService } from "../../services/dining.service";
import { Session } from "../../types/dining.types";
import { DiningRepository } from "../../repositories/dining.repository";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { OperationsRepository } from "../../../operations/repositories/operations.repository";
import { PrintingRepository } from "../../../printing/repositories/printing.repository";
import { PrintingService } from "../../../printing/services/printing.service";
import { OperationsService } from "../../../operations/services/operations.service";

let db: DatabaseService, dining: DiningService, token: string;
const dispatchOne = (
  db: DatabaseService,
  queue: string,
  submit: (queue: string, title: string, text: string) => Promise<string>,
) =>
  new PrintingService(new PrintingRepository(db), new UnitOfWork(db), {
    submit,
    check: async () => {},
  }).dispatchOne(queue);
const payload = {
  items: { beef: 2 },
  prices: { beef: 89000 },
  key: "phone-request-01",
  note: "Ít sốt",
};
beforeEach(() => {
  db = new DatabaseService(":memory:");
  dining = new DiningService(new DiningRepository(db), new UnitOfWork(db));
  db.transaction(() => dining.open({ table: "B01" }));
  token = db.get<Session>("SELECT * FROM sessions WHERE table_id='B01'")!.token;
});
afterEach(() => db.onModuleDestroy());
test("retry exactly once, preserves Python fingerprints, and rolls back invalid lines", () => {
  const first = db.transaction(() => dining.order(token, payload));
  assert.deepEqual(
    db.transaction(() => dining.order(token, payload)),
    first,
  );
  assert.throws(() =>
    db.transaction(() => dining.order(token, { ...payload, note: "Khác" })),
  );
  const legacyFingerprint = createHash("sha256")
    .update('[{"beef": 2}, "\\u00cdt s\\u1ed1t"]')
    .digest("hex");
  assert.equal(
    db.get("SELECT fingerprint FROM orders WHERE id=?", first.id)?.fingerprint,
    legacyFingerprint,
  );
  assert.throws(() =>
    db.transaction(() =>
      dining.order(token, {
        ...payload,
        key: "another-key",
        items: { beef: 1, missing: 2 },
      }),
    ),
  );
  assert.equal(db.get("SELECT COUNT(*) AS n FROM orders")?.n, 1);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM jobs")?.n, 1);
});
test("old token stops ordering, new guests see no old tickets, PIN attempts are limited", () => {
  for (let i = 0; i < 10; i++)
    assert.ok(
      "error" in db.transaction(() => dining.join({ table: "B01", code: "x" })),
    );
  assert.match(
    db.transaction(() => dining.join({ table: "B01", code: dining.pin(token) }))
      .error || "",
    /nhiều lần/,
  );
  db.transaction(() => dining.order(token, payload));
  db.transaction(() =>
    new OperationsService(
      new OperationsRepository(db),
      new UnitOfWork(db),
    ).checkout(dining.session(token).id),
  );
  assert.throws(() => db.transaction(() => dining.order(token, payload)));
  db.transaction(() => dining.open({ table: "B01" }));
  const session = db.get<Session>(
    "SELECT * FROM sessions WHERE status='open'",
  )!;
  assert.equal(dining.tickets(session.id).length, 0);
  assert.notEqual(session.token, token);
});
test("buffet charges seats once, included lines remain free and surcharge is charged", () => {
  db.transaction(() => dining.open({ table: "B02", guests: 2 }));
  const seat = db.get<Session>("SELECT * FROM sessions WHERE table_id='B02'")!;
  const order = db.transaction(() =>
    dining.order(seat.token, {
      ...payload,
      items: { beef: 3, tea: 2 },
      prices: { beef: 0, tea: 25000 },
    }),
  );
  db.transaction(() => dining.advance(order.id, "cooking"));
  assert.throws(() => db.transaction(() => dining.advance(order.id, "served")));
  const receipt = db.transaction(() =>
    new OperationsService(
      new OperationsRepository(db),
      new UnitOfWork(db),
    ).checkout(seat.id, "GUEST", "NUONG50"),
  );
  assert.equal(receipt.subtotal, 648000);
  assert.equal(receipt.total, 598000);
  assert.equal(db.get("SELECT COUNT(*) n FROM jobs")?.n, 1);
});
test("printer claims once, handles ambiguous submit without automatic reprint", async () => {
  db.transaction(() => dining.order(token, payload));
  let count = 0;
  assert.equal(
    await dispatchOne(db, "kitchen", async (_queue, _title, text) => {
      count++;
      assert.match(text, /2 x Ba chỉ bò/);
      return "queue-42";
    }),
    true,
  );
  assert.equal(
    await dispatchOne(db, "kitchen", async () => {
      count++;
      return "";
    }),
    false,
  );
  db.transaction(() =>
    dining.order(token, { ...payload, key: "next-phone-request" }),
  );
  assert.equal(
    await dispatchOne(db, "kitchen", async () => {
      throw new Error("timeout");
    }),
    true,
  );
  assert.equal(
    db.get("SELECT COUNT(*) n FROM jobs WHERE state='uncertain'")?.n,
    1,
  );
  assert.equal(
    await dispatchOne(db, "kitchen", async () => {
      count++;
      return "";
    }),
    false,
  );
  assert.equal(count, 1);
});
