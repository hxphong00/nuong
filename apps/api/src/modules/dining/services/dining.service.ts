import { BadRequestException, Injectable } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { newId, newGuestToken } from "../../../common/utils/id.util";
import { DiningRepository } from "../repositories/dining.repository";
import { openTableSchema, orderSchema } from "../dto/dining.dto";
import { orderFingerprint, tablePin } from "../utils/order-fingerprint.util";

const states = ["received", "cooking", "ready", "served"];
const includedItems = new Set(["beef", "pork", "rice", "kimchi"]);
@Injectable()
export class DiningService {
  constructor(
    private readonly repository: DiningRepository,
    private readonly unitOfWork: UnitOfWork,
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
      const expected = Buffer.from(this.pin(seat.token));
      if (
        Buffer.byteLength(code) !== expected.length ||
        !timingSafeEqual(Buffer.from(code), expected)
      ) {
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
      const { items, prices, key, note } = parsed.data;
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
      this.repository.createOrder(id, sessionId, key, fingerprint, note);
      for (const [productId, qty] of Object.entries(items)) {
        const product = menu.get(productId);
        if (!product || !product.available)
          throw new BadRequestException("Món đã hết hoặc không tồn tại");
        if (prices[productId] !== product.price)
          throw new BadRequestException(
            "Giá món vừa thay đổi. Đóng giỏ và chọn lại mục Chọn món để xem giá mới.",
          );
        this.repository.addOrderItem(
          id,
          productId,
          product.name,
          product.price,
          qty,
        );
      }
      this.repository.enqueuePrint(id);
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
    const index = states.indexOf(target);
    if (index < 1) throw new BadRequestException("Trạng thái không hợp lệ");
    return this.unitOfWork.transaction(() => {
      if (!this.repository.advanceOrder(id, target, states[index - 1]))
        throw new BadRequestException("Phiếu đã thay đổi, vui lòng tải lại");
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
