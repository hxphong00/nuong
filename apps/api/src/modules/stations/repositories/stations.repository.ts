import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { StationAssignmentDto } from "../dto/station-assignment.dto";
import type { Item, Ticket, TicketRow } from "../types/stations.types";

const defaultStations = {
  grill: "Trạm thịt nướng",
  hot: "Bếp nóng & lẩu",
  bar: "Quầy nước",
};

@Injectable()
export class StationsRepository {
  constructor(private readonly db: DatabaseService) {
    this.initStations();
  }
  initStations() {
    this.db.transaction(() => {
      this.db.connection.exec(`
        CREATE TABLE IF NOT EXISTS kitchen_stations(
          id TEXT PRIMARY KEY, name TEXT NOT NULL, queue_name TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS product_stations(
          product_id TEXT PRIMARY KEY REFERENCES products(id),
          station_id TEXT NOT NULL REFERENCES kitchen_stations(id)
        );
        CREATE TABLE IF NOT EXISTS station_tickets(
          id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
          station_id TEXT NOT NULL REFERENCES kitchen_stations(id),
          status TEXT NOT NULL CHECK(status IN ('received','cooking','ready','served')),
          created_at TEXT NOT NULL, UNIQUE(order_id, station_id)
        );
        CREATE TABLE IF NOT EXISTS station_ticket_items(
          ticket_id TEXT NOT NULL REFERENCES station_tickets(id), product_id TEXT NOT NULL,
          name TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0), PRIMARY KEY(ticket_id, product_id)
        );`);
      for (const [id, name] of Object.entries(defaultStations)) {
        this.db.run(
          "INSERT OR IGNORE INTO kitchen_stations(id,name) VALUES (?,?)",
          id,
          name,
        );
      }
    });
  }

  productRouting(productId: string) {
    return this.db.get<{ category: string; station_id: string | null }>(
      `SELECT p.category, s.station_id FROM products p
      LEFT JOIN product_stations s ON s.product_id=p.id WHERE p.id=?`,
      productId,
    );
  }
  hasStation(id: string) {
    return Boolean(
      this.db.get("SELECT 1 FROM kitchen_stations WHERE id=?", id),
    );
  }
  assignStation({ productId, stationId }: StationAssignmentDto) {
    this.db.run(
      `INSERT INTO product_stations(product_id,station_id) VALUES (?,?)
      ON CONFLICT(product_id) DO UPDATE SET station_id=excluded.station_id`,
      productId,
      stationId,
    );
  }
  hasOrder(id: string) {
    return Boolean(this.db.get("SELECT 1 FROM orders WHERE id=?", id));
  }
  preparationItems(orderId: string) {
    return this.db.all<Item>(
      `SELECT product_id,name,qty FROM order_items
      WHERE order_id=? AND product_id <> 'buffet-package' ORDER BY rowid`,
      orderId,
    );
  }
  addTicket(id: string, orderId: string, station: string, createdAt: string) {
    this.db.run(
      `INSERT INTO station_tickets(id,order_id,station_id,status,created_at)
      VALUES (?,?,?,'received',?)`,
      id,
      orderId,
      station,
      createdAt,
    );
  }
  addItem(ticketId: string, item: Item) {
    this.db.run(
      "INSERT INTO station_ticket_items(ticket_id,product_id,name,qty) VALUES (?,?,?,?)",
      ticketId,
      item.product_id,
      item.name,
      item.qty,
    );
  }
  orderTickets(orderId: string) {
    return this.fetchTickets("WHERE st.order_id=?", [orderId]);
  }
  ticketById(id: string) {
    return this.fetchTickets("WHERE st.id=?", [id])[0];
  }
  advanceTicket(id: string, previous: string, next: string) {
    return Boolean(
      this.db.run(
        "UPDATE station_tickets SET status=? WHERE id=? AND status=?",
        next,
        id,
        previous,
      ).changes,
    );
  }
  hasTicket(id: string) {
    return Boolean(this.db.get("SELECT 1 FROM station_tickets WHERE id=?", id));
  }
  private fetchTickets(where: string, params: string[]): Ticket[] {
    const tickets = this.db.all<TicketRow>(
      `SELECT st.id, st.order_id, st.station_id, ks.name AS station_name,
      s.table_id, o.note, st.status, st.created_at
      FROM station_tickets st JOIN kitchen_stations ks ON ks.id=st.station_id
      JOIN orders o ON o.id=st.order_id JOIN sessions s ON s.id=o.session_id
      ${where} ORDER BY st.rowid`,
      ...params,
    );
    return tickets.map((ticket) => ({
      ...ticket,
      items: this.db.all<Item>(
        "SELECT product_id, name, qty FROM station_ticket_items WHERE ticket_id=? ORDER BY rowid",
        ticket.id,
      ),
    }));
  }

  listStationTickets(
    stationId: string | null = null,
    sessionId: string | null = null,
  ): Ticket[] {
    const clauses: string[] = [];
    const params: string[] = [];
    if (stationId !== null) {
      clauses.push("st.station_id=?");
      params.push(stationId);
    }
    if (sessionId !== null) {
      clauses.push("o.session_id=?");
      params.push(sessionId);
    }
    return this.fetchTickets(
      clauses.length ? "WHERE " + clauses.join(" AND ") : "",
      params,
    );
  }
}
