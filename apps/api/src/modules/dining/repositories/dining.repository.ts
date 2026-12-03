import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import {
  Product,
  Session,
  Table,
  Ticket,
  OrderItem,
} from "../types/dining.types";

@Injectable()
export class DiningRepository {
  constructor(private readonly db: DatabaseService) {}
  sessionByToken(token: string) {
    return this.db.get<Session>("SELECT * FROM sessions WHERE token=?", token);
  }
  openSession(table: string) {
    return this.db.get<Session>(
      "SELECT * FROM sessions WHERE table_id=? AND status='open'",
      table,
    );
  }
  tableExists(table: string) {
    return !!this.db.get("SELECT 1 FROM dining_tables WHERE id=?", table);
  }
  hasBuffet(sessionId: string) {
    return !!this.db.get(
      "SELECT 1 FROM buffet_sessions WHERE session_id=?",
      sessionId,
    );
  }
  products() {
    return this.db.all<Product>("SELECT * FROM products");
  }
  createSession(id: string, table: string, token: string) {
    this.db.run(
      "INSERT INTO sessions(id,table_id,status,token) VALUES(?,?,'open',?)",
      id,
      table,
      token,
    );
  }
  addBuffet(sessionId: string, guests: number, orderId: string, price: number) {
    this.db.run("INSERT INTO buffet_sessions VALUES(?,?)", sessionId, guests);
    this.db.run(
      "INSERT INTO orders VALUES(?,?,'served',?,'buffet','buffet','Suất buffet đã mở tại quầy')",
      orderId,
      sessionId,
      new Date().toISOString(),
    );
    this.addOrderItem(
      orderId,
      "buffet-package",
      "Suất buffet Bếp Than",
      price,
      guests,
    );
  }
  joinAttempts(table: string, window: number) {
    return (
      this.db.get<{ attempts: number }>(
        "SELECT attempts FROM join_attempts WHERE table_id=? AND window=?",
        table,
        window,
      )?.attempts || 0
    );
  }
  recordJoinFailure(table: string, window: number) {
    this.db.run(
      `INSERT INTO join_attempts VALUES(?,?,1) ON CONFLICT(table_id) DO UPDATE SET
      attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END,window=excluded.window`,
      table,
      window,
    );
  }
  previousOrder(sessionId: string, key: string) {
    return this.db.get<{ id: string; fingerprint: string }>(
      "SELECT id,fingerprint FROM orders WHERE session_id=? AND request_id=?",
      sessionId,
      key,
    );
  }
  recentOrderItems(sessionId: string, productIds: string[]) {
    return this.db.all<{
      productId: string; name: string; qty: number; orderId: string; createdAt: string;
    }>(
      `SELECT i.product_id AS productId, i.name, i.qty, o.id AS orderId, o.created_at AS createdAt
       FROM orders o JOIN order_items i ON i.order_id=o.id
       WHERE o.session_id=? AND o.status!='cancelled' AND o.request_id!='buffet'
       AND i.product_id!='buffet-package' AND i.product_id IN (${productIds.map(() => "?").join(",")})
       ORDER BY o.rowid, i.rowid`,
      sessionId, ...productIds,
    );
  }
  createOrder(
    id: string,
    sessionId: string,
    key: string,
    fingerprint: string,
    note: string,
  ) {
    this.db.run(
      "INSERT INTO orders VALUES(?,?,'received',?,?,?,?)",
      id,
      sessionId,
      new Date().toISOString(),
      key,
      fingerprint,
      note,
    );
  }
  addOrderItem(
    orderId: string,
    productId: string,
    name: string,
    price: number,
    quantity: number,
  ) {
    this.db.run(
      "INSERT INTO order_items VALUES(?,?,?,?,?)",
      orderId,
      productId,
      name,
      price,
      quantity,
    );
  }
  enqueuePrint(orderId: string) {
    this.db.run("INSERT INTO jobs(order_id) VALUES(?)", orderId);
  }
  tickets(sessionId?: string) {
    const clause = sessionId
      ? "WHERE o.session_id=?"
      : "WHERE s.status='open' OR o.status!='served' OR j.state IN ('pending','uncertain','sending')";
    return this.db
      .all<Omit<Ticket, "items">>(
        `SELECT o.id,o.session_id,o.status,o.note,o.created_at,s.table_id,j.state print_state,j.detail
      FROM orders o JOIN sessions s ON s.id=o.session_id LEFT JOIN jobs j ON j.order_id=o.id ${clause} ORDER BY o.rowid DESC`,
        ...(sessionId ? [sessionId] : []),
      )
      .map((t) => ({
        ...t,
        items: this.db.all<OrderItem>(
          "SELECT name,price,qty FROM order_items WHERE order_id=?",
          t.id,
        ),
      }));
  }
  tables() {
    return this.db.all<Table>(
      `SELECT t.id,s.id session_id,s.token FROM dining_tables t LEFT JOIN sessions s ON s.table_id=t.id AND s.status='open' ORDER BY t.id`,
    );
  }
  advanceOrder(id: string, target: string, expected: string) {
    return !!this.db.run(
      "UPDATE orders SET status=? WHERE id=? AND status=?",
      target,
      id,
      expected,
    ).changes;
  }
  setAvailability(id: string, available: boolean) {
    return !!this.db.run(
      "UPDATE products SET available=? WHERE id=?",
      Number(available),
      id,
    ).changes;
  }
  closeEmptySession(id: string) {
    return !!this.db.run(
      `UPDATE sessions SET status='closed' WHERE id=? AND status='open' AND NOT EXISTS(SELECT 1 FROM orders WHERE session_id=sessions.id)`,
      id,
    ).changes;
  }
  confirmPrint(id: string) {
    return !!this.db.run(
      "UPDATE jobs SET state='confirmed',detail='' WHERE order_id=? AND state IN ('pending','uncertain','spooled')",
      id,
    ).changes;
  }
}
