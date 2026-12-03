import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../../../app.module";
import { ApiExceptionFilter } from "../../../../common/filters/api-exception.filter";

test("HTTP staff accounts enforce roles, conceal reports and revoke sessions", async () => {
  const previousPath = process.env.DATABASE_PATH;
  const previousKey = process.env.NUONG_STAFF_KEY;
  process.env.DATABASE_PATH = ":memory:";
  process.env.NUONG_STAFF_KEY = "http-master";
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalFilters(new ApiExceptionFilter());
  try {
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    const call = async (path: string, token?: string, body?: object) => {
      const response = await fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, body: await response.json() as any };
    };
    assert.equal((await call("/api/staff/auth/accounts")).status, 401);
    const tokens: Record<string, string> = {};
    const ids: Record<string, string> = {};
    for (const role of ["waiter", "kitchen", "cashier", "manager"]) {
      const created = await call("/api/staff/auth/accounts", "http-master", {
        username: role, display_name: role, role, password: "password",
      });
      assert.equal(created.status, 201);
      assert.ok(!("password_hash" in created.body));
      ids[role] = created.body.id;
      const login = await call("/api/staff/auth/login", undefined, { username: role, password: "password" });
      assert.equal(login.status, 200);
      tokens[role] = login.body.token;
      const me = await call("/api/staff/auth/me", tokens[role]);
      assert.equal(me.body.staff.role, role);
      assert.ok(me.body.permissions.includes("menu:read"));
      const dashboard = await call("/api/staff/dashboard", tokens[role]);
      assert.equal(dashboard.status, 200);
      assert.equal(dashboard.body.report === null, role !== "manager");
      if (role === "kitchen") assert.deepEqual(dashboard.body.tables, []);
    }
    assert.equal((await call("/api/staff/auth/accounts", tokens.waiter)).status, 403);
    assert.equal((await call("/api/staff/admin/catalog", tokens.kitchen)).status, 403);
    assert.equal((await call("/api/engage/queue", tokens.kitchen)).status, 403);
    assert.equal((await call("/api/engage/queue", tokens.waiter)).status, 200);
    assert.equal((await call("/api/staff/checkout", tokens.waiter, {})).status, 403);
    assert.equal((await call("/api/staff/advance", tokens.waiter, { id: "missing", status: "cooking" })).status, 403);
    assert.equal((await call("/api/staff/advance", tokens.kitchen, { id: "missing", status: "served" })).status, 403);
    assert.equal((await call("/api/staff/auth/login", undefined, { username: "manager", password: "wrong" })).status, 401);
    assert.equal((await call("/api/staff/auth/accounts", "http-master", { username: "bad", display_name: "Bad", role: "owner", password: "password" })).status, 400);
    const opened = await call("/api/staff/open", tokens.waiter, { table: "B01" });
    assert.equal(opened.status, 200);
    const cashierDash = await call("/api/staff/dashboard", tokens.cashier);
    const table = cashierDash.body.tables.find((item: { id: string }) => item.id === "B01");
    assert.equal(table.token, null);
    assert.equal(table.pin, null);
    assert.equal((await call(`/api/staff/auth/accounts/${ids.waiter}/active`, "http-master", { active: false })).status, 200);
    assert.equal((await call("/api/staff/auth/me", tokens.waiter)).status, 401);
    assert.equal((await call("/api/staff/auth/login", undefined, { username: "waiter", password: "password" })).status, 401);
    assert.equal((await call("/api/staff/auth/logout", tokens.cashier, {})).status, 200);
    assert.equal((await call("/api/staff/auth/me", tokens.cashier)).status, 401);
    assert.equal((await call("/api/staff/auth/me", "http-master")).body.staff.id, "master");
    assert.equal((await call("/api/staff/auth/login", undefined, { username: "manager", password: "password" })).status, 200);
    for (let i = 0; i < 10; i++)
      assert.equal((await call("/api/staff/auth/login", undefined, { username: "manager", password: "wrong" })).status, 401);
    assert.equal((await call("/api/staff/auth/login", undefined, { username: "manager", password: "password" })).status, 429);
  } finally {
    await app.close();
    if (previousPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousPath;
    if (previousKey === undefined) delete process.env.NUONG_STAFF_KEY;
    else process.env.NUONG_STAFF_KEY = previousKey;
  }
});
