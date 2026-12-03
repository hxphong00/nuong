import { BadRequestException, Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { EngagementRepository } from "../repositories/engagement.repository";
import type {
  BookingStateDto,
  MealReviewDto,
  ReservationDto,
  ServiceRequestDto,
} from "../dto/engagement.dto";

const previousBookingStates = {
  confirmed: ["pending"],
  completed: ["confirmed"],
  cancelled: ["pending", "confirmed"],
} as const;

@Injectable()
export class EngagementService {
  constructor(
    private readonly repo: EngagementRepository,
    private readonly uow: UnitOfWork,
  ) {}

  reserve(data: ReservationDto) {
    return this.uow.transaction(() => {
      const existing = this.repo.reservationByKey(data.key);
      if (existing) {
        if (
          existing.name !== data.name ||
          existing.phone !== data.phone ||
          existing.guests !== data.guests ||
          existing.arrival !== data.arrival
        ) {
          throw new BadRequestException(
            "Mã yêu cầu đã được dùng cho lần đặt khác.",
          );
        }
        return { id: existing.id, status: existing.status };
      }
      if (Date.parse(data.arrival) <= Date.now())
        throw new BadRequestException("Chọn ngày giờ đến trong tương lai.");
      const id = randomBytes(6).toString("hex").toUpperCase();
      this.repo.addReservation(id, data);
      return { id, status: "pending" };
    });
  }
  guestReceipt(token: string) {
    const receipt = this.repo.receiptForClosedSession(token);
    if (!receipt) return { receipt: null };
    return {
      receipt: {
        ...receipt,
        items: this.repo.receiptItems(receipt.id),
        reviewed: this.repo.hasReview(receipt.id),
      },
    };
  }
  review(token: string, review: MealReviewDto) {
    return this.uow.transaction(() => {
      const receipt = this.repo.receiptForClosedSession(token);
      if (!receipt)
        throw new BadRequestException(
          "Phiên này chưa có biên nhận để đánh giá.",
        );
      this.repo.addFirstReview(receipt.id, review);
      return {
        receipt: {
          ...receipt,
          items: this.repo.receiptItems(receipt.id),
          reviewed: true,
        },
      };
    });
  }
  private openSessionId(token: string) {
    const id = this.repo.openSessionId(token);
    if (!id)
      throw new BadRequestException(
        "Phiên bàn đã đóng hoặc mã QR không hợp lệ. Vui lòng liên hệ nhân viên.",
      );
    return id;
  }
  requests(token: string) {
    return {
      requests: this.repo.requestsForSession(this.openSessionId(token)),
    };
  }
  request(token: string, { kind }: ServiceRequestDto) {
    return this.uow.transaction(() => {
      const sessionId = this.openSessionId(token);
      this.repo.addPendingRequest(
        randomBytes(8).toString("hex"),
        sessionId,
        kind,
      );
      return { requests: this.repo.requestsForSession(sessionId) };
    });
  }
  staffQueue() {
    return {
      reservations: this.repo.activeReservations(),
      requests: this.repo.pendingRequests(),
      reviews: this.repo.recentReviews(),
    };
  }
  changeBookingState(data: BookingStateDto) {
    if (
      !this.repo.transitionReservation(data, previousBookingStates[data.status])
    )
      throw new BadRequestException(
        "Trạng thái đã thay đổi. Hãy tải lại danh sách.",
      );
    return { ok: true };
  }
  resolveRequest(id: string) {
    if (!this.repo.resolvePendingRequest(id))
      throw new BadRequestException("Yêu cầu đã được xử lý hoặc bàn đã đóng.");
    return { ok: true };
  }
}
