import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseService } from "../../database.service";
import { UnitOfWork } from "../../unit-of-work.service";
test("inner savepoint rolls back its own writes while outer transaction can commit", () => {
  const db = new DatabaseService(":memory:"),
    uow = new UnitOfWork(db);
  try {
    uow.transaction(() => {
      db.run("INSERT INTO members(code) VALUES('OUTER')");
      assert.throws(() =>
        uow.transaction(() => {
          db.run("INSERT INTO members(code) VALUES('INNER')");
          throw new Error("inner failure");
        }),
      );
    });
    assert.ok(db.get("SELECT 1 FROM members WHERE code='OUTER'"));
    assert.equal(db.get("SELECT 1 FROM members WHERE code='INNER'"), undefined);
  } finally {
    db.onModuleDestroy();
  }
});
test("preview restores session and loyalty writes even when nested use case commits", () => {
  const db = new DatabaseService(":memory:"),
    uow = new UnitOfWork(db);
  try {
    uow.transaction(() =>
      uow.preview(() =>
        uow.transaction(() =>
          db.run("INSERT INTO members(code) VALUES('QUOTE')"),
        ),
      ),
    );
    assert.equal(db.get("SELECT 1 FROM members WHERE code='QUOTE'"), undefined);
    assert.equal(uow.isTransaction, false);
  } finally {
    db.onModuleDestroy();
  }
});
