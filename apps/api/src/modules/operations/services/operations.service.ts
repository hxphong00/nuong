import { BadRequestException, Injectable } from "@nestjs/common";
import { newCompactUuid } from "../../../common/utils/id.util";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { OperationsRepository } from "../repositories/operations.repository";

import { normalizeCode } from "../../../common/utils/normalized-code.util";
import { Receipt, Redemption } from "../types/operations.types";

export const REWARD_POINTS = 20;
export const REWARD_DISCOUNT = 10_000;

@Injectable()
export class OperationsService {
  constructor(
    private readonly repository: OperationsRepository,
    private readonly uow: UnitOfWork,
  ) {}

  // The caller's write transaction also contains the final amount and shift checks.
  checkout(
    sessionId: string,
    memberInput?: unknown,
    voucherInput?: unknown,
  ): Receipt {
    if (!this.uow.isTransaction)
      throw new Error("Checkout requires a write transaction");
    if (typeof sessionId !== "string")
      throw new BadRequestException("Phiên bàn không còn mở.");
    const prior = this.repository.receiptBySession(sessionId);
    if (prior) return prior;
    const session = this.repository.sessionStatus(sessionId);
    if (session?.status !== "open")
      throw new BadRequestException("Phiên bàn không còn mở.");
    const member = normalizeCode(memberInput, "Mã hội viên");
    const voucher = normalizeCode(voucherInput, "Mã voucher");
    const lines = this.repository.saleLines(sessionId);
    const subtotal = lines.reduce(
      (sum, line) => sum + line.price * line.qty,
      0,
    );
    if (subtotal <= 0)
      throw new BadRequestException("Bàn chưa có tiền món để thu.");
    if (!Number.isSafeInteger(subtotal))
      throw new BadRequestException("Tiền món vượt giới hạn xử lý.");
    const discount = voucher
      ? this.voucherDiscount(voucher, member, subtotal)
      : 0;
    const total = subtotal - discount;
    const points = member ? Math.floor(total / 10_000) : 0;
    if (member) this.repository.ensureMember(member);
    const receiptId = newCompactUuid();
    this.repository.insertReceipt(
      {
        id: receiptId,
        session_id: sessionId,
        subtotal,
        discount,
        total,
        member,
        voucher,
        points_earned: points,
      },
      lines,
    );
    this.repository.closeSession(sessionId);
    return this.repository.receiptById(receiptId)!;
  }

  private voucherDiscount(
    voucher: string,
    member: string | null,
    subtotal: number,
  ): number {
    const campaign = this.repository.activeCampaign(voucher);
    if (!campaign)
      throw new BadRequestException("Mã voucher không hợp lệ hoặc đã tắt.");
    const reward = this.repository.rewardOwner(voucher);
    if (reward && reward.member !== member) {
      throw new BadRequestException(
        "Voucher đổi điểm chỉ dùng được cho đúng mã hội viên.",
      );
    }
    if (subtotal < campaign.minimum) {
      throw new BadRequestException(
        `Voucher yêu cầu tiền món từ ${campaign.minimum.toLocaleString("vi-VN")} đồng.`,
      );
    }
    const used = this.repository.voucherUseCount(voucher)!;
    if (used.count >= campaign.max_uses)
      throw new BadRequestException("Voucher đã hết lượt sử dụng.");
    return Math.min(subtotal, campaign.discount);
  }

  report() {
    const totals = this.repository.receiptTotals()!;
    const topItems = this.repository.topItems();
    return { ...totals, net_total: totals.total - totals.refund_total, top_items: topItems };
  }

  memberBalance(memberInput: unknown) {
    const code = normalizeCode(memberInput, "Mã hội viên");
    const member = this.repository.memberBalance(code);
    if (!member) throw new BadRequestException("Không tìm thấy hội viên.");
    return member;
  }

  // Caller serializes the balance check and voucher issuance in a write transaction.
  redeemPoints(memberInput: unknown, requestKey: unknown): Redemption {
    if (!this.uow.isTransaction)
      throw new Error("Point redemption requires a write transaction");
    const member = normalizeCode(memberInput, "Mã hội viên");
    if (
      typeof requestKey !== "string" ||
      requestKey.trim() !== requestKey ||
      !/^[a-zA-Z0-9_-]{8,100}$/.test(requestKey)
    ) {
      throw new BadRequestException("Mã yêu cầu đổi điểm không hợp lệ.");
    }
    const prior = this.repository.redemptionByKey(requestKey);
    if (prior) {
      if (prior.member !== member)
        throw new BadRequestException("Mã yêu cầu đã dùng cho hội viên khác.");
      return prior;
    }
    if (this.memberBalance(member).points < REWARD_POINTS) {
      throw new BadRequestException(
        `Cần đủ ${REWARD_POINTS} điểm để đổi voucher.`,
      );
    }
    const voucher =
      "TV-" + newCompactUuid().slice(0, 24).toUpperCase();
    this.repository.insertRewardVoucher(
      voucher,
      REWARD_DISCOUNT,
      REWARD_DISCOUNT,
    );
    this.repository.insertRedemption(
      requestKey,
      member,
      voucher,
      REWARD_POINTS,
    );
    return this.repository.redemptionByKey(requestKey)!;
  }

  rewardHistory(memberInput: unknown) {
    const balance = this.memberBalance(memberInput);
    const history = this.repository.rewardHistory(balance.code);
    return { ...balance, history };
  }
}
