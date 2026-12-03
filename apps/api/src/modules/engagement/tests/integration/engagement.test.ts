import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { INestApplication, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DatabaseModule } from "../../../../infrastructure/database/database.module";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { EngagementModule } from "../../engagement.module";

@Module({ imports: [DatabaseModule, EngagementModule] })
class EngagementTestApp {}

let app: INestApplication;
let db: DatabaseService;
let base: string;
const priorKey = process.env.NUONG_STAFF_KEY;
const priorPath = process.env.DATABASE_PATH;
beforeEach(async () => {
  process.env.DATABASE_PATH = ":memory:";
  process.env.NUONG_STAFF_KEY = "engagement-integration-test";
  app = await NestFactory.create(EngagementTestApp, {
    logger: false,
    abortOnError: false,
  });
  db = app.get(DatabaseService);
  db.run(
    "INSERT INTO sessions VALUES('session1','B01','open','guest1'),('session2','B02','open','guest2')",
  );
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
});
afterEach(async () => {
  await app?.close();
  if (priorKey === undefined) delete process.env.NUONG_STAFF_KEY;
  else process.env.NUONG_STAFF_KEY = priorKey;
  if (priorPath === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = priorPath;
});
async function http(
  action: string,
  body?: Record<string, unknown>,
  staff = false,
  token = "guest1",
  status = 200,
) {
  const headers: Record<string, string> = {
    "x-table-token": token,
    "content-type": "application/json",
  };
  if (staff) headers.authorization = "Bearer engagement-integration-test";
  const response = await fetch(base + "/api/engage/" + action, {
    method: body ? "POST" : "GET",
    headers,
    body: JSON.stringify(body),
  });
  const result = (await response.json()) as Record<string, any>;
  assert.equal(response.status, status, JSON.stringify(result));
  return result;
}
const booking = () => ({
  name: " An ",
  phone: "0901 234 567",
  guests: 2,
  key: "booking-request-0123",
  arrival: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
});

test("booking replay, normalization, guarded queue and legal state changes", async () => {
  const data = booking();
  const placed = await http("reserve", data);
  assert.deepEqual(await http("reserve", data), placed);
  await http("reserve", { ...data, guests: 3 }, false, "", 400);
  await http("queue", undefined, false, "", 401);
  const change = (status: string, expected = 200) =>
    http("booking-state", { id: placed.id, status }, true, "", expected);
  await change("completed", 400);
  await change("confirmed");
  const row = (await http("queue", undefined, true)).reservations[0];
  assert.equal(row.name, "An");
  assert.equal(row.phone, "0901234567");
  assert.equal(row.arrival, data.arrival + ":00+07:00");
  assert.equal((await http("reserve", data)).status, "confirmed");
  await change("completed");
  assert.deepEqual((await http("queue", undefined, true)).reservations, []);
  await change("cancelled", 400);
});
test("request DTOs reject wrong dates, counts, contacts and keys", async () => {
  for (const change of [
    { guests: true },
    { guests: 100 },
    { phone: "wrong" },
    { arrival: "2020-08-10T09:00" },
    { arrival: "2100-02-30T18:00" },
    { arrival: "2100-01-01T24:00" },
    { key: "short" },
  ]) {
    await http("reserve", { ...booking(), ...change }, false, "", 400);
  }
  assert.deepEqual((await http("queue", undefined, true)).reservations, []);
});
test("service requests have table scope, accept retries and close with the session", async () => {
  const pending = await http("requests", { kind: "help" });
  assert.deepEqual(await http("requests", { kind: "help" }), pending);
  assert.deepEqual(
    (await http("requests", undefined, false, "guest2")).requests,
    [],
  );
  const { id } = pending.requests[0];
  await http("resolve", { id }, false, "", 401);
  await http("resolve", { id }, true);
  await http("resolve", { id }, true, "", 400);
  assert.equal((await http("requests")).requests[0].status, "done");
  await http("requests", { kind: "bill" });
  db.run("UPDATE sessions SET status='closed' WHERE token='guest1'");
  assert.deepEqual((await http("queue", undefined, true)).requests, []);
  await http("requests", { kind: "bill" }, false, "guest1", 400);
});
test("only a closed paid session receives its own receipt and may leave one private review", async () => {
  db.run("INSERT INTO members(code) VALUES('VIP123')");
  db.run(`INSERT INTO receipts(id,session_id,subtotal,discount,total,member,voucher,points_earned)
    VALUES ('r1','session1',356000,50000,306000,'VIP123','NUONG50',30)`);
  db.run("INSERT INTO receipt_items VALUES('r1','beef','Bò',89000,4)");
  assert.equal((await http("receipt")).receipt, null);
  db.run("UPDATE sessions SET status='closed' WHERE token='guest1'");
  const bill = (await http("receipt")).receipt;
  assert.equal(bill.total, 306000);
  assert.equal(bill.discount, 50000);
  assert.equal(bill.items[0].qty, 4);
  assert.equal(bill.reviewed, false);
  for (const field of ["voucher", "member", "points_earned", "session_id"])
    assert.ok(!(field in bill));
  for (const stars of [0, 6, true, "5"])
    await http("receipt", { stars }, false, "guest1", 400);
  await http(
    "receipt",
    { stars: 5, comment: "a".repeat(501) },
    false,
    "guest1",
    400,
  );
  await http("receipt", { stars: 4, comment: " Riêng cho quán " });
  assert.equal(
    (await http("receipt", { stars: 2, comment: "Đổi sau" })).receipt.reviewed,
    true,
  );
  assert.ok(!JSON.stringify(await http("receipt")).includes("Riêng cho quán"));
  assert.deepEqual(
    (await http("queue", undefined, true)).reviews.map(
      (r: Record<string, unknown>) => [r.stars, r.comment],
    ),
    [[4, "Riêng cho quán"]],
  );
  for (const token of ["guest2", "invalid"]) {
    assert.equal(
      (await http("receipt", undefined, false, token)).receipt,
      null,
    );
    await http("receipt", { stars: 5 }, false, token, 400);
  }
});
