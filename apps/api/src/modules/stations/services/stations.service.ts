import { BadRequestException, Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { StationsRepository } from "../repositories/stations.repository";
import type { Ticket } from "../types/stations.types";

const categories = new Map([
  ["Thịt nướng", "grill"],
  ["Món kèm", "hot"],
  ["Đồ uống", "bar"],
]);
const previousStatus = new Map([
  ["cooking", "received"],
  ["ready", "cooking"],
  ["served", "ready"],
]);

@Injectable()
export class StationsService {
  constructor(
    private readonly repo: StationsRepository,
    private readonly uow: UnitOfWork,
  ) {}
  initStations() {
    this.repo.initStations();
  }
  setProductStation(productId: string, stationId: string) {
    this.uow.transaction(() => {
      if (!this.repo.productRouting(productId))
        throw new BadRequestException("Món ăn không tồn tại");
      if (!this.repo.hasStation(stationId))
        throw new BadRequestException("Trạm bếp không tồn tại");
      this.repo.assignStation({ productId, stationId });
    });
  }
  getProductStation(productId: string): string {
    const product = this.repo.productRouting(productId);
    if (!product) throw new BadRequestException("Món ăn không tồn tại");
    return product.station_id ?? categories.get(product.category) ?? "hot";
  }
  routeOrder(orderId: string): Ticket[] {
    return this.uow.transaction(() => {
      if (!this.repo.hasOrder(orderId))
        throw new BadRequestException("Không tìm thấy đơn hàng");
      const existing = this.repo.orderTickets(orderId);
      if (existing.length) return existing;
      const items = this.repo.preparationItems(orderId);
      const tickets = new Map<string, string>();
      const createdAt = new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
      for (const item of items) {
        const station = this.getProductStation(item.product_id);
        let id = tickets.get(station);
        if (!id) {
          id = randomBytes(8).toString("hex");
          tickets.set(station, id);
          this.repo.addTicket(id, orderId, station, createdAt);
        }
        this.repo.addItem(id, item);
      }
      return this.repo.orderTickets(orderId);
    });
  }
  advanceStationTicket(ticketId: string, nextStatus: string) {
    const previous = previousStatus.get(nextStatus);
    if (!previous)
      throw new BadRequestException("Trạng thái phiếu trạm không hợp lệ");
    if (this.repo.advanceTicket(ticketId, previous, nextStatus)) return;
    if (!this.repo.hasTicket(ticketId))
      throw new BadRequestException("Không tìm thấy phiếu trạm");
    throw new BadRequestException("Chuyển trạng thái phiếu trạm không hợp lệ");
  }
  listStationTickets(
    stationId: string | null = null,
    sessionId: string | null = null,
  ) {
    return this.repo.listStationTickets(stationId, sessionId);
  }
  formatStationSlip(ticketId: string) {
    const ticket = this.repo.ticketById(ticketId);
    if (!ticket) throw new BadRequestException("Không tìm thấy phiếu trạm");
    const lines = [
      `${ticket.station_name} • Bàn ${ticket.table_id}`,
      `Phiếu trạm: ${ticket.id}`,
      `Đơn hàng: ${ticket.order_id}`,
      `Thời gian: ${ticket.created_at}`,
      "",
      ...ticket.items.map((item) => `${item.qty}x ${item.name}`),
    ];
    if (ticket.note) lines.push("", `Ghi chú: ${ticket.note}`);
    return lines.join("\n");
  }
}
