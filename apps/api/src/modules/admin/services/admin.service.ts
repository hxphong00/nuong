import { BadRequestException, Injectable } from "@nestjs/common";
import { newCompactUuid } from "../../../common/utils/id.util";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { normalizeCode } from "../../../common/utils/normalized-code.util";
import {
  OperationsService,
  REWARD_POINTS,
  REWARD_DISCOUNT,
} from "../../operations/services/operations.service";
import {
  CreateProductDto,
  UpdateProductDto,
  VoucherDto,
  ReceiptListDto,
  RedeemDto,
} from "../dto/admin.dto";
import { AdminRepository } from "../repositories/admin.repository";

@Injectable()
export class AdminService {
  constructor(
    private readonly repository: AdminRepository,
    private readonly operations: OperationsService,
    private readonly uow: UnitOfWork,
  ) {}

  catalog() {
    return {
      products: this.repository.products(),
      vouchers: this.repository.campaigns(),
    };
  }
  createProduct(product: CreateProductDto) {
    const id = newCompactUuid();
    this.repository.createProduct(id, product);
    return { id };
  }
  updateProduct(product: UpdateProductDto) {
    if (!this.repository.updateProduct(product.id, product))
      throw new BadRequestException("Món cần chỉnh sửa không tồn tại.");
    return { id: product.id };
  }
  createVoucher(input: VoucherDto) {
    return this.uow.transaction(() => {
      const v = this.editableCampaign(input);
      if (!this.repository.createCampaign(v))
        throw new BadRequestException("Mã voucher đã tồn tại.");
      return { code: v.code };
    });
  }
  updateVoucher(input: VoucherDto) {
    return this.uow.transaction(() => {
      const v = this.editableCampaign(input);
      const used = this.repository.voucherUses(v.code);
      if (v.max_uses < used)
        throw new BadRequestException(
          `Hạn mức không được thấp hơn ${used} lượt đã dùng.`,
        );
      if (!this.repository.updateCampaign(v))
        throw new BadRequestException("Chiến dịch không tồn tại.");
      return { code: v.code };
    });
  }
  private editableCampaign(input: VoucherDto) {
    const code = normalizeCode(input.code, "Mã voucher");
    if (!code) throw new BadRequestException("Nhập mã voucher.");
    if (this.repository.isPersonalVoucher(code))
      throw new BadRequestException(
        "Voucher cá nhân đã phát hành qua đổi điểm.",
      );
    return { ...input, code };
  }
  listReceipts(query: ReceiptListDto) {
    const limit = 25;
    const rows = this.repository.searchReceipts(
      query.q ?? "",
      query.before ?? "9223372036854775807",
      limit + 1,
    );
    return {
      receipts: rows.slice(0, limit),
      next: rows.length > limit ? rows[limit - 1].cursor : null,
    };
  }
  receipt(id: string) {
    const receipt = this.repository.receipt(id);
    if (!receipt) throw new BadRequestException("Không tìm thấy phiếu thu.");
    return { receipt, items: this.repository.receiptItems(id) };
  }
  rewards(member?: string) {
    return {
      cost: REWARD_POINTS,
      discount: REWARD_DISCOUNT,
      member: member ? this.operations.rewardHistory(member) : null,
    };
  }
  redeem(input: RedeemDto) {
    return this.uow.transaction(() =>
      this.operations.redeemPoints(input.member, input.key),
    );
  }
}
