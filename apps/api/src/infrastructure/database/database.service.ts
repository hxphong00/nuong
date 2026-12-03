import { Inject, Injectable, Optional, OnModuleDestroy } from "@nestjs/common";
import { DatabaseSync, SQLInputValue } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly connection: DatabaseSync;
  private depth = 0;

  constructor(
    @Optional()
    @Inject("DATABASE_PATH")
    path = process.env.DATABASE_PATH || ".local/restaurant.sqlite3",
  ) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.connection = new DatabaseSync(path);
    this.connection.exec(
      "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL;",
    );
    this.connection.exec(readFileSync(join(__dirname, "schema.sql"), "utf8"));
    this.transaction(() => {
      for (let i = 1; i <= 12; i++)
        this.run(
          "INSERT OR IGNORE INTO dining_tables VALUES(?)",
          "B" + String(i).padStart(2, "0"),
        );
      const menu = [
        [
          "beef",
          "Ba chỉ bò sốt lê",
          "Thịt nướng",
          "Sốt lê, tỏi và nước tương",
          89000,
        ],
        [
          "rib",
          "Dẻ sườn bò",
          "Thịt nướng",
          "Ướp muối biển, dùng kèm lá mè",
          129000,
        ],
        ["pork", "Ba chỉ heo cay", "Thịt nướng", "Sốt ớt Hàn Quốc", 79000],
        [
          "rice",
          "Cơm trộn thố đá",
          "Món kèm",
          "Rau củ, trứng và tương ớt",
          59000,
        ],
        [
          "kimchi",
          "Canh kim chi",
          "Món kèm",
          "Kim chi cải thảo, đậu phụ",
          49000,
        ],
        ["tea", "Trà lúa mạch", "Đồ uống", "Trà rang lạnh", 25000],
      ];
      for (const item of menu)
        this.run(
          "INSERT OR IGNORE INTO products(id,name,category,description,price) VALUES(?,?,?,?,?)",
          ...item,
        );
    });
  }

  get<T = Record<string, any>>(
    sql: string,
    ...params: SQLInputValue[]
  ): T | undefined {
    return this.connection.prepare(sql).get(...params) as T | undefined;
  }

  all<T = Record<string, any>>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.connection.prepare(sql).all(...params) as T[];
  }

  run(sql: string, ...params: SQLInputValue[]) {
    return this.connection.prepare(sql).run(...params);
  }

  /** Synchronous callbacks keep the whole write transaction within one event-loop turn. */
  transaction<T>(fn: () => T): T {
    const nested = this.depth > 0;
    const savepoint = "tx_" + this.depth;
    this.connection.exec(nested ? "SAVEPOINT " + savepoint : "BEGIN IMMEDIATE");
    this.depth++;
    try {
      const result = fn();
      if (result instanceof Promise)
        throw new Error("Database transactions must be synchronous");
      this.connection.exec(nested ? "RELEASE " + savepoint : "COMMIT");
      return result;
    } catch (error) {
      this.connection.exec(
        nested
          ? "ROLLBACK TO " + savepoint + "; RELEASE " + savepoint
          : "ROLLBACK",
      );
      throw error;
    } finally {
      this.depth--;
    }
  }

  preview<T>(fn: () => T): T {
    // Always rollback, including receipt, points and session state.
    this.connection.exec("SAVEPOINT quote");
    try {
      return fn();
    } finally {
      this.connection.exec("ROLLBACK TO quote; RELEASE quote");
    }
  }

  onModuleDestroy() {
    this.connection.close();
  }
}
