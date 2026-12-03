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
import { StationsService } from "../../../stations/services/stations.service";
import { StationsRepository } from "../../../stations/repositories/stations.repository";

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
  const uow = new UnitOfWork(db);
  dining = new DiningService(new DiningRepository(db), uow,
    new StationsService(new StationsRepository(db), uow));
  db.transaction(() => dining.open({ table: "B01" }));
  token = db.get<Session>("SELECT * FROM sessions WHERE table_id='B01'")!.token;
});
afterEach(() => db.onModuleDestroy());
test("order, preparation routes and print job commit together and retries keep the same tickets", () => {
  db.connection.exec(`CREATE TRIGGER reject_station BEFORE INSERT ON station_ticket_items
    BEGIN SELECT RAISE(ABORT, 'station failure'); END;`);
  assert.throws(() => dining.order(token, payload), /station failure/);
  for (const table of ["orders", "order_items", "jobs", "station_tickets", "station_ticket_items"])
    assert.equal(db.get(`SELECT COUNT(*) AS n FROM ${table}`)?.n, 0);
  db.connection.exec("DROP TRIGGER reject_station");
  const first = dining.order(token, payload);
  const tickets = db.all("SELECT * FROM station_tickets");
  assert.equal(tickets.length, 1);
  assert.deepEqual(dining.order(token, payload), first);
  assert.deepEqual(db.all("SELECT * FROM station_tickets"), tickets);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM jobs")?.n, 1);
});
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
  const first = db.transaction(() => dining.order(token, payload));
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
    dining.order(token, { ...payload, key: "next-phone-request", confirmRecentOrderIds: [first.id] }),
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

test("fixed table QR opens an ala carte session once and multiple devices share its token", () => {
  const first = dining.enter({ table: "B02" });
  assert.ok(first.token);
  assert.deepEqual(dining.enter({ table: "B02" }), first);
  const seat = dining.session(first.token);
  assert.equal(seat.table_id, "B02");
  assert.equal(db.get("SELECT COUNT(*) n FROM sessions WHERE table_id='B02'")?.n, 1);
  assert.equal(db.get("SELECT COUNT(*) n FROM buffet_sessions WHERE session_id=?", seat.id)?.n, 0);
  assert.equal(dining.menu(seat.id).find(p => p.id === "beef")?.price, 89000);
  assert.deepEqual(dining.join({ table: "B02", code: dining.pin(first.token) }), first);
});

test("invalid fixed QR table or payload makes no writes", () => {
  const changes = db.connection.prepare("SELECT total_changes() AS n").get()!.n;
  for (const input of [{ table: "missing" }, { table: "" }, { table: 1 }, {}, { table: "B02", guests: 2 }])
    assert.throws(() => dining.enter(input));
  assert.equal(db.connection.prepare("SELECT total_changes() AS n").get()!.n, changes);
});

test("fixed table QR preserves buffet configured by staff", () => {
  dining.open({ table: "B02", guests: 2 });
  const entered = dining.enter({ table: "B02" });
  const seat = dining.session(entered.token);
  assert.equal(db.get("SELECT guests FROM buffet_sessions WHERE session_id=?", seat.id)?.guests, 2);
  assert.equal(dining.menu(seat.id).find(p => p.id === "beef")?.price, 0);
  assert.equal(db.get("SELECT COUNT(*) n FROM orders WHERE session_id=? AND request_id='buffet'", seat.id)?.n, 1);
  assert.deepEqual(dining.enter({ table: "B02" }), entered);
});

test("scanning the fixed QR after payment creates a fresh session and the old token remains closed", () => {
  const first = dining.enter({ table: "B02" });
  const seat = dining.session(first.token);
  dining.order(first.token, payload);
  db.transaction(() => new OperationsService(new OperationsRepository(db), new UnitOfWork(db)).checkout(seat.id));
  const next = dining.enter({ table: "B02" });
  assert.notEqual(next.token, first.token);
  assert.equal(dining.session(next.token).table_id, "B02");
  assert.throws(() => dining.session(first.token), /đã đóng/);
  assert.throws(() => dining.order(first.token, { ...payload, key: "old-token-order" }), /đã đóng/);
  assert.deepEqual(dining.tickets(dining.session(next.token).id), []);
  assert.equal(db.get("SELECT COUNT(*) n FROM sessions WHERE table_id='B02' AND status='open'")?.n, 1);
});
