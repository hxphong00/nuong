import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { StaffGuard } from "../../roles/guards/staff.guard";
import { RequirePermission } from "../../roles/decorators/require-permission.decorator";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { AdminService } from "../services/admin.service";
import {
  productSchema,
  updateProductSchema,
  voucherSchema,
  receiptSchema,
  receiptListSchema,
  rewardsSchema,
  redeemSchema,
  CreateProductDto,
  UpdateProductDto,
  VoucherDto,
  ReceiptDto,
  ReceiptListDto,
  RewardsDto,
  RedeemDto,
} from "../dto/admin.dto";

@Controller("api/staff/admin")
@UseGuards(StaffGuard)
@RequirePermission("admin:manage")
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("catalog")
  catalog() {
    return this.admin.catalog();
  }

  @Get("receipt")
  @RequirePermission("cashier:quote")
  receipt(@Query(new ZodValidationPipe(receiptSchema)) query: ReceiptDto) {
    return this.admin.receipt(query.id);
  }

  @Get("receipts")
  @RequirePermission("cashier:quote")
  listReceipts(
    @Query(new ZodValidationPipe(receiptListSchema)) query: ReceiptListDto,
  ) {
    return this.admin.listReceipts(query);
  }

  @Get("rewards")
  @RequirePermission("cashier:balance")
  rewards(@Query(new ZodValidationPipe(rewardsSchema)) query: RewardsDto) {
    return this.admin.rewards(query.member);
  }

  @Post("rewards/redeem")
  @RequirePermission("cashier:balance")
  @HttpCode(200)
  redeem(@Body(new ZodValidationPipe(redeemSchema)) input: RedeemDto) {
    return this.admin.redeem(input);
  }

  @Post("product/create")
  @HttpCode(200)
  createProduct(
    @Body(new ZodValidationPipe(productSchema)) input: CreateProductDto,
  ) {
    return this.admin.createProduct(input);
  }

  @Post("product/update")
  @HttpCode(200)
  updateProduct(
    @Body(new ZodValidationPipe(updateProductSchema)) input: UpdateProductDto,
  ) {
    return this.admin.updateProduct(input);
  }

  @Post("voucher/create")
  @HttpCode(200)
  createVoucher(@Body(new ZodValidationPipe(voucherSchema)) input: VoucherDto) {
    return this.admin.createVoucher(input);
  }

  @Post("voucher/update")
  @HttpCode(200)
  updateVoucher(@Body(new ZodValidationPipe(voucherSchema)) input: VoucherDto) {
    return this.admin.updateVoucher(input);
  }
}
