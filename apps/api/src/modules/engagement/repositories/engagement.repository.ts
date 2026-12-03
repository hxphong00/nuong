import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type {
  BookingStateDto,
  MealReviewDto,
  ReservationDto,
  ServiceRequestDto,
} from "../dto/engagement.dto";
import type {
  Reservation,
  GuestReceipt,
  GuestRequest,
  QueueRequest,
  ReceiptItem,
  StaffReview,
} from "../types/engagement.types";

@Injectable()
export class EngagementRepository {
  constructor(private readonly db: DatabaseService) {}

  reservationByKey(key: string) {
    return this.db.get<Reservation>(
      "SELECT id,name,phone,guests,arrival,status FROM reservations WHERE request_key=?",
      key,
    );
  }
  addReservation(id: string, data: ReservationDto) {
    this.db.run(
      `INSERT INTO reservations (id,request_key,name,phone,arrival,guests,status)
      VALUES (?,?,?,?,?,?,'pending')`,
      id,
      data.key,
      data.name,
      data.phone,
      data.arrival,
      data.guests,
    );
  }
  transitionReservation(
    { id, status }: BookingStateDto,
    previous: readonly string[],
  ) {
    const marks = previous.map(() => "?").join(",");
    return Boolean(
      this.db.run(
        `UPDATE reservations SET status=? WHERE id=? AND status IN (${marks})`,
        status,
        id,
        ...previous,
      ).changes,
    );
  }
  receiptForClosedSession(token: string) {
    return this.db.get<GuestReceipt>(
      `SELECT r.id,s.table_id,r.subtotal,r.discount,r.total,
      strftime('%Y-%m-%dT%H:%M:%SZ',r.paid_at) AS paid_at FROM receipts r
      JOIN sessions s ON s.id=r.session_id WHERE s.token=? AND s.status='closed'`,
      token,
    );
  }
  addFirstReview(id: string, review: MealReviewDto) {
    this.db.run(
      `INSERT INTO meal_reviews (receipt_id,stars,comment) VALUES (?,?,?)
      ON CONFLICT(receipt_id) DO NOTHING`,
      id,
      review.stars,
      review.comment,
    );
  }
  hasReview(id: string) {
    return Boolean(
      this.db.get("SELECT 1 FROM meal_reviews WHERE receipt_id=?", id),
    );
  }
  receiptItems(id: string) {
    return this.db.all<ReceiptItem>(
      "SELECT name,price,qty FROM receipt_items WHERE receipt_id=? ORDER BY name,price",
      id,
    );
  }
  openSessionId(token: string) {
    return this.db.get<{ id: string }>(
      "SELECT id FROM sessions WHERE token=? AND status='open'",
      token,
    )?.id;
  }
  addPendingRequest(
    id: string,
    sessionId: string,
    kind: ServiceRequestDto["kind"],
  ) {
    this.db.run(
      `INSERT INTO service_requests(id,session_id,kind,status,created_at)
      VALUES (?,?,?,'pending',strftime('%Y-%m-%dT%H:%M:%S+00:00','now'))
      ON CONFLICT(session_id,kind) WHERE status='pending' DO NOTHING`,
      id,
      sessionId,
      kind,
    );
  }
  requestsForSession(id: string) {
    return this.db.all<GuestRequest>(
      "SELECT id,kind,status,created_at FROM service_requests WHERE session_id=? ORDER BY rowid DESC",
      id,
    );
  }
  resolvePendingRequest(id: string) {
    return Boolean(
      this.db.run(
        "UPDATE service_requests SET status='done' WHERE id=? AND status='pending'",
        id,
      ).changes,
    );
  }
  activeReservations() {
    return this.db.all<Reservation>(
      "SELECT id,name,phone,guests,arrival,status FROM reservations WHERE status IN ('pending','confirmed') ORDER BY arrival",
    );
  }
  pendingRequests() {
    return this.db
      .all<QueueRequest>(`SELECT r.id,r.kind,r.created_at,s.table_id FROM service_requests r
      JOIN sessions s ON s.id=r.session_id WHERE r.status='pending' AND s.status='open' ORDER BY r.created_at,r.rowid`);
  }
  recentReviews() {
    return this.db.all<StaffReview>(`SELECT s.table_id,m.stars,m.comment,
      strftime('%Y-%m-%dT%H:%M:%SZ',m.created_at) AS created_at FROM meal_reviews m
      JOIN receipts r ON r.id=m.receipt_id JOIN sessions s ON s.id=r.session_id ORDER BY m.rowid DESC LIMIT 100`);
  }
}
