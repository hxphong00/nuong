import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { PrintJob } from "../types/printing.types";
@Injectable()
export class PrintingRepository {
  constructor(private readonly db: DatabaseService) {}
  nextPending(): PrintJob | undefined {
    const row = this.db.get<{
      order_id: string;
      table_id: string;
      note: string;
      created_at: string;
    }>(`SELECT j.order_id,s.table_id,o.note,o.created_at FROM jobs j JOIN orders o ON o.id=j.order_id
      JOIN sessions s ON s.id=o.session_id WHERE j.state='pending' ORDER BY o.rowid LIMIT 1`);
    if (!row) return;
    return {
      id: row.order_id,
      table: row.table_id,
      note: row.note,
      createdAt: row.created_at,
      items: this.db.all<{ name: string; qty: number }>(
        "SELECT name,qty FROM order_items WHERE order_id=?",
        row.order_id,
      ),
    };
  }
  markSending(id: string) {
    this.db.run("UPDATE jobs SET state='sending' WHERE order_id=?", id);
  }
  recordResult(id: string, state: "spooled" | "uncertain", detail: string) {
    this.db.run(
      "UPDATE jobs SET state=?,detail=? WHERE order_id=?",
      state,
      detail,
      id,
    );
  }
  recoverInterrupted() {
    this.db.run("UPDATE jobs SET state='uncertain' WHERE state='sending'");
  }
}
