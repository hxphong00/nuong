import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../../../app.module";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { ApiExceptionFilter } from "../../../../common/filters/api-exception.filter";
import { RolesService } from "../../../roles/services/roles.service";
import { DiningService } from "../../../dining/services/dining.service";

let app: INestApplication;
let base: string;
let cashier: string;
let kitchen: string;
let waiter: string;
const oldPath = process.env.DATABASE_PATH;
const oldKey = process.env.NUONG_STAFF_KEY;

async function request(path: string, token: string | null = "http-master", body?: unknown) {
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(token ? { Authorization: "Bearer " + token } : {}), "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() as any };
}

before(async () => {
  process.env.DATABASE_PATH = ":memory:";
  process.env.NUONG_STAFF_KEY = "http-master";
  app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
  const roles = app.get(RolesService);
  roles.createStaff("cashier-http", "Thu ngân", "cashier", "password-http");
  roles.createStaff("kitchen-http", "Đầu bếp", "kitchen", "password-http");
  cashier = roles.authenticateStaff("cashier-http", "password-http").token;
  kitchen = roles.authenticateStaff("kitchen-http", "password-http").token;
  roles.createStaff("waiter-http", "Phục vụ", "waiter", "password-http");
  waiter = roles.authenticateStaff("waiter-http", "password-http").token;
});

after(async () => {
  await app?.close();
  if (oldPath === undefined) delete process.env.DATABASE_PATH; else process.env.DATABASE_PATH = oldPath;
  if (oldKey === undefined) delete process.env.NUONG_STAFF_KEY; else process.env.NUONG_STAFF_KEY = oldKey;
});

test("shift HTTP validates input, reconciles cash and records the authenticated actor", async () => {
  assert.equal((await request("/api/staff/shifts/current", null)).status, 401);
  assert.equal((await request("/api/staff/shifts/current", kitchen)).status, 403);
  assert.deepEqual((await request("/api/staff/shifts/current", cashier)).body, null);
  assert.equal((await request("/api/staff/shifts/open", cashier, { openedBy: "forged", openingCash: "100" })).status, 400);
  const opened = await request("/api/staff/shifts/open", cashier, { openingCash: 100000 });
  assert.equal(opened.status, 200);
  assert.equal(opened.body.opened_by, "cashier-http");
  const shift = opened.body.id;
  assert.equal((await request("/api/staff/shifts/movements", cashier, { kind: "out", amount: 10000, reason: "Mua đá" })).body.created_by, "cashier-http");
  assert.equal((await request("/api/staff/shifts/" + shift, cashier)).body.expected_cash, 90000);
  assert.equal((await request("/api/staff/shifts/close", cashier, { closedBy: "forged", actualCash: 85000 })).status, 400);
  const closed = await request("/api/staff/shifts/close", cashier, { actualCash: 85000, varianceNote: "Thiếu quỹ" });
  assert.equal(closed.body.closed_by, "cashier-http");
  assert.equal(closed.body.variance, -5000);
});

test("refund HTTP requires manager approval and prevents changed retries or over-refunding", async () => {
  const db = app.get(DatabaseService);
  db.run("INSERT INTO sessions VALUES('http-paid-session','B12','closed','http-paid-token')");
  db.run("INSERT INTO receipts(id,session_id,subtotal,discount,total,points_earned) VALUES('http-receipt','http-paid-session',100000,0,100000,0)");
  const refund = { receiptId: "http-receipt", amount: 20000, reason: "Trả món", requestedBy: "Thu ngân", requestId: "http-refund-1" };
  assert.equal((await request("/api/staff/shifts/refunds", cashier, refund)).status, 403);
  const first = await request("/api/staff/shifts/refunds", "http-master", refund);
  assert.equal(first.status, 200);
  assert.equal(first.body.approved_by, "master");
  assert.equal((await request("/api/staff/shifts/refunds", "http-master", refund)).body.id, first.body.id);
  assert.equal((await request("/api/staff/shifts/refunds", "http-master", { ...refund, amount: 10000 })).status, 400);
  assert.equal((await request("/api/staff/shifts/refunds", "http-master", { ...refund, requestId: "http-refund-2", amount: 80001 })).status, 400);
});

test("station HTTP enforces permissions, validates transitions and exposes routed tickets", async () => {
  assert.equal((await request("/api/staff/stations", null)).status, 401);
  assert.equal((await request("/api/staff/stations", cashier)).status, 403);
  const list = await request("/api/staff/stations", kitchen);
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 3);
  assert.equal((await request("/api/staff/stations/assignment", kitchen, { productId: "tea", stationId: "hot" })).status, 403);
  assert.equal((await request("/api/staff/stations/assignment", "http-master", { productId: "tea", stationId: "hot" })).status, 200);
  assert.deepEqual((await request("/api/staff/stations/product/tea")).body, { stationId: "hot" });
  const dining = app.get(DiningService);
  dining.open({ table: "B01", guests: 0 });
  const session = app.get(DatabaseService).get<{ id: string; token: string }>("SELECT id,token FROM sessions WHERE table_id='B01' AND status='open'")!;
  const order = dining.order(session.token, { items: { tea: 1 }, prices: { tea: 25000 }, key: "http-order-key", note: "Ít đá" });
  const routed = await request("/api/staff/stations/route", kitchen, { orderId: order.id });
  assert.equal(routed.status, 200);
  const ticket = routed.body[0];
  assert.equal(ticket.station_id, "hot");
  assert.equal((await request("/api/staff/stations/tickets?stationId=hot&sessionId=" + session.id, kitchen)).body.length, 1);
  assert.equal((await request("/api/staff/stations/tickets?stationId=", kitchen)).status, 400);
  assert.equal((await request("/api/staff/stations/advance", kitchen, { ticketId: ticket.id, status: "served" })).status, 403);
  assert.equal((await request("/api/staff/stations/advance", waiter, { ticketId: ticket.id, status: "cooking" })).status, 403);
  assert.equal((await request("/api/staff/stations/advance", waiter, { ticketId: ticket.id, status: "served" })).status, 400);
  for (const status of ["cooking", "ready", "served"]) {
    assert.equal((await request("/api/staff/stations/advance", status === "served" ? waiter : kitchen, { ticketId: ticket.id, status })).status, 200);
  }
  assert.equal(app.get(DatabaseService).get("SELECT status FROM orders WHERE id=?", order.id)?.status, "served");
  assert.match((await request("/api/staff/stations/slip/" + ticket.id, kitchen)).body.text, /Ít đá/);
});
