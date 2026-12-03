import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { secretsEqual } from "../../../common/utils/crypto.util";
import { parseStoredUtcTimestamp } from "../utils/stored-timestamp.util";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { newId } from "../../../common/utils/id.util";
import { DiningRepository } from "../repositories/dining.repository";
import { enterTableSchema, openTableSchema, orderSchema } from "../dto/dining.dto";
import { newGuestToken } from "../utils/guest-token.util";
import { orderFingerprint } from "../utils/order-fingerprint.util";
import { tablePin } from "../utils/table-pin.util";
import { StationsService } from "../../stations/services/stations.service";
import { PREVIOUS_ORDER_STAGE } from "../../stations/types/stations.types";

const includedItems = new Set(["beef", "pork", "rice", "kimchi"]);
@Injectable()
export class DiningService {
  constructor(
    private readonly repository: DiningRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly stations: StationsService,
  ) {}
  session(token: string) {
    const seat = this.repository.sessionByToken(token);
    if (!seat || seat.status !== "open")
      throw new BadRequestException(
        "Phiên bàn đã đóng hoặc mã QR không hợp lệ. Vui lòng liên hệ nhân viên.",
      );
    return seat;
  }
  menu(sessionId: string) {
    const buffet = this.repository.hasBuffet(sessionId);
    return this.repository
      .products()
      .map((p) => ({
        ...p,
        included: buffet && includedItems.has(p.id),
        price: buffet && includedItems.has(p.id) ? 0 : p.price,
      }));
  }
  products() {
    return this.repository.products();
  }
  open(input: unknown) {
    const parsed = openTableSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Bàn hoặc số suất buffet không hợp lệ");
    const { table, guests } = parsed.data;
    return this.unitOfWork.transaction(() => {
      if (!this.repository.tableExists(table))
        throw new BadRequestException("Bàn không tồn tại");
      if (this.repository.openSession(table))
        throw new BadRequestException("Bàn đã mở, vui lòng tải lại");
      const id = newId();
      this.repository.createSession(id, table, newGuestToken());
      if (guests) this.repository.addBuffet(id, guests, newId(), 299000);
      return { ok: true };
    });
  }
  enter(input: unknown) {
    const parsed = enterTableSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException("Mã bàn không hợp lệ");
    return this.unitOfWork.transaction(() => {
      const { table } = parsed.data;
      if (!this.repository.tableExists(table))
        throw new BadRequestException("Bàn không tồn tại");
      const existing = this.repository.openSession(table);
      if (existing) return { token: existing.token };
      const token = newGuestToken();
      this.repository.createSession(newId(), table, token);
      return { token };
    });
  }
  pin(token: string) {
    return tablePin(token);
  }
  join(body: Record<string, unknown>) {
    return this.unitOfWork.transaction(() => {
      const table = typeof body.table === "string" ? body.table : "";
      const seat = this.repository.openSession(table);
      if (!seat) return { error: "Bàn chưa mở. Vui lòng liên hệ nhân viên." };
      const window = Math.floor(Date.now() / 60000);
      if (this.repository.joinAttempts(table, window) >= 10)
        return { error: "Đã thử nhiều lần. Vui lòng chờ một phút." };
      const code = typeof body.code === "string" ? body.code : "";
      if (!secretsEqual(code, this.pin(seat.token))) {
        this.repository.recordJoinFailure(table, window);
        return { error: "Mã vào bàn chưa đúng." };
      }
      return { token: seat.token };
    });
  }
  order(token: string, input: unknown) {
    const parsed = orderSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(
        "Giỏ món, bảng giá hoặc ghi chú không hợp lệ",
      );
    return this.unitOfWork.transaction(() => {
      const sessionId = this.session(token).id;
      const { items, prices, key, note, confirmRecentOrderIds = [] } = parsed.data;
      const fingerprint = orderFingerprint(items, note);
      const previous = this.repository.previousOrder(sessionId, key);
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          throw new BadRequestException(
            "Mã lần gọi đã được sử dụng cho giỏ món khác",
          );
        return { id: previous.id };
      }
      const id = newId(),
        menu = new Map(this.menu(sessionId).map((p) => [p.id, p]));
      for (const [productId, qty] of Object.entries(items)) {
        const product = menu.get(productId);
        if (!product || !product.available)
          throw new BadRequestException("Món đã hết hoặc không tồn tại");
        if (prices[productId] !== product.price)
          throw new BadRequestException(
            "Giá món vừa thay đổi. Đóng giỏ và chọn lại mục Chọn món để xem giá mới.",
          );
      }
      const now = Date.now();
      const recentItems = this.repository.recentOrderItems(sessionId, Object.keys(items))
        .flatMap(({ createdAt, ...item }) => {
          const elapsed = now - parseStoredUtcTimestamp(createdAt);
          return elapsed >= 0 && elapsed < 60000
            ? [{ ...item, secondsAgo: Math.floor(elapsed / 1000) }] : [];
        });
      const recentOrderIds = [...new Set(recentItems.map(item => item.orderId))];
      const confirmed = new Set(confirmRecentOrderIds);
      if (recentOrderIds.some(orderId => !confirmed.has(orderId)))
        throw new ConflictException({
          message: "Bàn vừa gọi món này trong vòng một phút. Bạn có muốn gọi thêm không?",
          code: "RECENT_ORDER_CONFIRMATION",
          recentItems,
          recentOrderIds,
        });
      this.repository.createOrder(id, sessionId, key, fingerprint, note);
      for (const [productId, qty] of Object.entries(items)) {
        const product = menu.get(productId)!;
        this.repository.addOrderItem(
          id,
          productId,
          product.name,
          product.price,
          qty,
        );
      }
      this.repository.enqueuePrint(id);
      this.stations.routeOrder(id);
      return { id };
    });
  }
  tickets(sessionId?: string) {
    return this.repository.tickets(sessionId).map((ticket) => {
      if (sessionId) {
        delete ticket.print_state;
        delete ticket.detail;
      }
      return ticket;
    });
  }
  tables() {
    return this.repository
      .tables()
      .map((t) => ({ ...t, pin: t.token ? this.pin(t.token) : null }));
  }
  advance(id: string, target: string) {
    const expected = PREVIOUS_ORDER_STAGE.get(target);
    if (!expected) throw new BadRequestException("Trạng thái không hợp lệ");
    return this.unitOfWork.transaction(() => {
      if (!this.repository.advanceOrder(id, target, expected))
        throw new BadRequestException("Phiếu đã thay đổi, vui lòng tải lại");
      this.stations.syncOrderStatus(id, target);
      return { ok: true };
    });
  }
  setAvailability(id: string, available: boolean) {
    return this.unitOfWork.transaction(() => {
      if (!this.repository.setAvailability(id, available))
        throw new BadRequestException("Món không hợp lệ");
      return { ok: true };
    });
  }
  closeEmpty(sessionId: string) {
    return this.unitOfWork.transaction(() => {
      if (!this.repository.closeEmptySession(sessionId))
        throw new BadRequestException("Chỉ được đóng bàn trống");
      return { ok: true };
    });
  }
  confirmPrint(id: string) {
    return this.unitOfWork.transaction(() => {
      if (!this.repository.confirmPrint(id))
        throw new BadRequestException("Trạng thái in đã thay đổi");
      return { ok: true };
    });
  }
}
