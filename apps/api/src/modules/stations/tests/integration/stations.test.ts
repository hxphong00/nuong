import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { DiningService } from "../../../dining/services/dining.service";
import { DiningRepository } from "../../../dining/repositories/dining.repository";
import type { Session } from "../../../dining/types/dining.types";
import { UnitOfWork } from "../../../../infrastructure/database/unit-of-work.service";
import { StationsRepository } from "../../repositories/stations.repository";
import { StationsService } from "../../services/stations.service";

let db: DatabaseService;
let stations: StationsService;
let dining: DiningService;
let session: Session;

function openTable(table: string, guests: number) {
  dining.open({ table, guests });
  return db.get<Session>(
    "SELECT * FROM sessions WHERE table_id=? AND status='open'",
    table,
  )!;
}
function order(items: Record<string, number>, note = "", seat = session) {
  const prices = Object.fromEntries(
    dining.menu(seat.id).map((p) => [p.id, p.price]),
  );
  return db.transaction(() =>
    dining.order(seat.token, { items, prices, key: "test-123456", note }),
  ).id;
}

beforeEach(() => {
  db = new DatabaseService(":memory:");
  const uow = new UnitOfWork(db);
  stations = new StationsService(new StationsRepository(db), uow);
  dining = new DiningService(new DiningRepository(db), uow, stations);
  session = openTable("B01", 2);
});
afterEach(() => db.onModuleDestroy());

test("station seed is repeatable without overwriting existing queues", () => {
  db.run("UPDATE kitchen_stations SET queue_name='printer' WHERE id='bar'");
  stations.initStations();
  assert.deepEqual(
    Object.fromEntries(
      db.all("SELECT * FROM kitchen_stations").map((r) => [r.id, r.name]),
    ),
    { grill: "Trạm thịt nướng", hot: "Bếp nóng & lẩu", bar: "Quầy nước" },
  );
  assert.equal(
    db.get("SELECT queue_name FROM kitchen_stations WHERE id='bar'")
      ?.queue_name,
    "printer",
  );
});

test("category defaults route meat, sides, drinks and unknown categories", () => {
  db.run(
    "INSERT INTO products(id,name,category,price) VALUES ('dessert','Chè','Tráng miệng',35000)",
  );
  assert.deepEqual(
    ["beef", "rice", "tea", "dessert"].map((id) =>
      stations.getProductStation(id),
    ),
    ["grill", "hot", "bar", "hot"],
  );
  assert.throws(
    () => stations.getProductStation("missing"),
    /Món ăn không tồn tại/,
  );
});

test("explicit routing can be changed and rejects unknown dishes or stations", () => {
  assert.equal(stations.getProductStation("kimchi"), "hot");
  for (const id of ["grill", "bar"]) {
    stations.setProductStation("kimchi", id);
    assert.equal(stations.getProductStation("kimchi"), id);
  }
  assert.throws(
    () => stations.setProductStation("missing", "hot"),
    /Món ăn không tồn tại/,
  );
  assert.throws(
    () => stations.setProductStation("kimchi", "unknown"),
    /Trạm bếp không tồn tại/,
  );
});

test("separate tickets preserve ordered names, counts, table and notes", () => {
  const tickets = stations.routeOrder(
    order({ beef: 2, rib: 1, rice: 1, tea: 3 }, "Ít cay"),
  );
  assert.deepEqual(
    tickets.map((t) => t.station_id),
    ["grill", "hot", "bar"],
  );
  assert.deepEqual(
    tickets.map((t) => t.items.map((item) => [item.product_id, item.qty])),
    [
      [
        ["beef", 2],
        ["rib", 1],
      ],
      [["rice", 1]],
      [["tea", 3]],
    ],
  );
  assert.ok(
    tickets.every(
      (t) =>
        t.status === "received" && t.table_id === "B01" && t.note === "Ít cay",
    ),
  );
  assert.equal(tickets[0].station_name, "Trạm thịt nướng");
});

test("cashier buffet fee creates no preparation ticket", () => {
  const buffet = db.get("SELECT id FROM orders WHERE request_id='buffet'")!;
  assert.deepEqual(stations.routeOrder(buffet.id), []);
  assert.throws(
    () => stations.routeOrder("missing"),
    /Không tìm thấy đơn hàng/,
  );
});

test("routing retries reuse original tickets even after dish assignments change", () => {
  const id = order({ beef: 1, tea: 2 });
  const first = stations.routeOrder(id);
  stations.setProductStation("beef", "hot");
  assert.deepEqual(stations.routeOrder(id), first);
  assert.equal(stations.listStationTickets().length, 2);
});

test("routing rolls back all partial ticket rows on failure", () => {
  const id = order({ beef: 1, rice: 1 });
  db.run("DELETE FROM station_ticket_items WHERE ticket_id IN (SELECT id FROM station_tickets WHERE order_id=?)", id);
  db.run("DELETE FROM station_tickets WHERE order_id=?", id);
  db.run("INSERT INTO order_items VALUES(?,'removed','Món cũ',1000,1)", id);
  assert.throws(() => stations.routeOrder(id), /Món ăn không tồn tại/);
  assert.deepEqual(stations.listStationTickets(), []);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM station_ticket_items")?.n, 0);
});

test("a ticket can advance one step independently per station", () => {
  const [grill, hot] = stations.routeOrder(order({ beef: 1, rice: 1, tea: 1 }));
  for (const state of ["cooking", "ready", "served"])
    stations.advanceStationTicket(grill.id, state);
  assert.deepEqual(
    stations.listStationTickets(null, session.id).map((t) => t.status),
    ["served", "received", "received"],
  );
  assert.throws(
    () => stations.advanceStationTicket(grill.id, "cooking"),
    /Chuyển trạng thái/,
  );
  assert.throws(
    () => stations.advanceStationTicket(hot.id, "ready"),
    /Chuyển trạng thái/,
  );
  assert.throws(
    () => stations.advanceStationTicket(hot.id, "invalid"),
    /Trạng thái phiếu trạm/,
  );
  assert.throws(
    () => stations.advanceStationTicket("missing", "cooking"),
    /Không tìm thấy phiếu/,
  );
});

test("station and session filters can be combined", () => {
  const otherSeat = openTable("B02", 0);
  stations.routeOrder(order({ beef: 1, tea: 1 }));
  stations.routeOrder(order({ tea: 2 }, "Không đá", otherSeat));
  assert.equal(stations.listStationTickets("bar").length, 2);
  const [ticket] = stations.listStationTickets("bar", otherSeat.id);
  assert.equal(ticket.table_id, "B02");
  assert.equal(ticket.note, "Không đá");
});

test("station slip includes ticket id, table, order time, kitchen lines and note", () => {
  const orderId = order({ beef: 2, rib: 1 }, "Nướng vừa");
  const [ticket] = stations.routeOrder(orderId);
  const slip = stations.formatStationSlip(ticket.id);
  for (const text of [
    "Trạm thịt nướng",
    "B01",
    ticket.id,
    orderId,
    ticket.created_at,
    "2x Ba chỉ bò sốt lê",
    "1x Dẻ sườn bò",
    "Nướng vừa",
  ]) {
    assert.ok(slip.includes(text), text);
  }
  assert.throws(
    () => stations.formatStationSlip("missing"),
    /Không tìm thấy phiếu/,
  );
});

test("station progress updates guest order only after every station reaches that stage", () => {
  const orderId = order({ beef: 1, tea: 1 });
  const [grill, bar] = stations.routeOrder(orderId);
  const status = () => db.get("SELECT status FROM orders WHERE id=?", orderId)?.status;
  stations.advanceStationTicket(grill.id, "cooking");
  assert.equal(status(), "received");
  stations.advanceStationTicket(bar.id, "cooking");
  assert.equal(status(), "cooking");
  stations.advanceStationTicket(grill.id, "ready");
  stations.advanceStationTicket(grill.id, "served");
  assert.equal(status(), "cooking");
  stations.advanceStationTicket(bar.id, "ready");
  assert.equal(status(), "ready");
  stations.advanceStationTicket(bar.id, "served");
  assert.equal(status(), "served");
});

test("whole-order advancement catches up slower stations without moving faster stations back", () => {
  const orderId = order({ beef: 1, tea: 1 });
  const [grill] = stations.routeOrder(orderId);
  stations.advanceStationTicket(grill.id, "cooking");
  stations.advanceStationTicket(grill.id, "ready");
  dining.advance(orderId, "cooking");
  assert.deepEqual(stations.routeOrder(orderId).map(t => t.status), ["ready", "cooking"]);
  dining.advance(orderId, "ready");
  assert.deepEqual(stations.routeOrder(orderId).map(t => t.status), ["ready", "ready"]);
  dining.advance(orderId, "served");
  assert.deepEqual(stations.routeOrder(orderId).map(t => t.status), ["served", "served"]);
});

test("legacy orders backfill station tickets at their existing progress and preserve routing on retries", () => {
  for (const status of ["cooking", "ready", "served"]) {
    const id = "legacy-" + status;
    db.run("INSERT INTO orders VALUES(?,?,?,? ,?,?,?)", id, session.id, status, "2026-01-01T00:00:00Z", id, id, "Đơn cũ");
    db.run("INSERT INTO order_items VALUES(?,'beef','Bò cũ',89000,2)", id);
    db.run("INSERT INTO order_items VALUES(?,'tea','Trà cũ',25000,1)", id);
    const routed = stations.routeOrder(id);
    assert.equal(routed.length, 2);
    assert.ok(routed.every(ticket => ticket.status === status));
    assert.equal(db.get("SELECT status FROM orders WHERE id=?", id)?.status, status);
    stations.setProductStation("beef", "hot");
    assert.deepEqual(stations.routeOrder(id), routed);
    stations.setProductStation("beef", "grill");
  }
});

test("cancelled legacy orders cannot create preparation tickets", () => {
  db.run("INSERT INTO orders VALUES('legacy-cancelled',?,'cancelled',?,'legacy-cancelled','legacy-cancelled','Hủy')", session.id, "2026-01-01T00:00:00Z");
  db.run("INSERT INTO order_items VALUES('legacy-cancelled','beef','Bò',89000,1)");
  assert.throws(() => stations.routeOrder("legacy-cancelled"), /đã hủy/);
  assert.deepEqual(stations.listStationTickets(), []);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM station_ticket_items")?.n, 0);
});
