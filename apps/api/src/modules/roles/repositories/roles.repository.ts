import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { Staff, Account } from "../types/staff.types";

@Injectable()
export class RolesRepository {
  constructor(private readonly db: DatabaseService) {
    db.connection.exec(`
      CREATE TABLE IF NOT EXISTS staff_accounts(
        id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('waiter','kitchen','cashier','manager')),
        password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS staff_tokens(
        token TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff_accounts(id),
        created_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
      );
    `);
  }

  createAccount(account: Account, passwordHash: string): boolean {
    const result = this.db.run(
      `INSERT INTO staff_accounts(id,username,display_name,role,password_hash,active,created_at)
       VALUES(?,?,?,?,?,1,?) ON CONFLICT(username) DO NOTHING`,
      account.id,
      account.username,
      account.display_name,
      account.role,
      passwordHash,
      account.created_at,
    );
    return Number(result.changes) > 0;
  }

  findByUsername(username: string) {
    return this.db.get<Account & { password_hash: string }>(
      "SELECT * FROM staff_accounts WHERE username=?",
      username,
    );
  }

  issueToken(token: string, staffId: string, createdAt: string) {
    this.db.run(
      "INSERT INTO staff_tokens(token,staff_id,created_at,revoked) VALUES(?,?,?,0)",
      token,
      staffId,
      createdAt,
    );
  }

  revokeToken(token: string): boolean {
    return (
      Number(
        this.db.run("UPDATE staff_tokens SET revoked=1 WHERE token=?", token)
          .changes,
      ) > 0
    );
  }

  setActive(staffId: string, active: boolean): boolean {
    return this.db.transaction(() => {
      const changed = Number(this.db.run(
        "UPDATE staff_accounts SET active=? WHERE id=?", Number(active), staffId,
      ).changes) > 0;
      if (changed && !active)
        this.db.run("UPDATE staff_tokens SET revoked=1 WHERE staff_id=?", staffId);
      return changed;
    });
  }

  listAccounts(): Account[] {
    return this.db.all<Account>(
      "SELECT id,username,display_name,role,active,created_at FROM staff_accounts ORDER BY created_at,username",
    );
  }

  lookupActiveToken(token: string): Staff | undefined {
    return this.db.get<Staff>(
      `SELECT a.id,a.username,a.display_name,a.role
       FROM staff_tokens t JOIN staff_accounts a ON a.id=t.staff_id
       WHERE t.token=? AND t.revoked=0 AND a.active=1`,
      token,
    );
  }
}
