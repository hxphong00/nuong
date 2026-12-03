import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { RequirePermission } from "../../roles/decorators/require-permission.decorator";
import { StaffGuard } from "../../roles/guards/staff.guard";
import type { StaffRequest } from "../../roles/types/staff-request.types";
import {
  checkoutSchema,
  CheckoutDto,
  memberQuerySchema,
  quoteSchema,
  QuoteDto,
} from "../dto/staff.dto";
import { StaffService } from "../services/staff.service";

@UseGuards(StaffGuard)
@Controller("api/staff")
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get("dashboard")
  @RequirePermission("menu:read")
  dashboard(@Req() request: StaffRequest) {
    return this.staff.dashboard(request.staff.role);
  }

  @Get("balance")
  @RequirePermission("cashier:balance")
  balance(
    @Query(new ZodValidationPipe(memberQuerySchema))
    query: z.infer<typeof memberQuerySchema>,
  ) {
    return this.staff.balance(query.member);
  }

  @Post("quote")
  @RequirePermission("cashier:quote")
  @HttpCode(200)
  quote(@Body(new ZodValidationPipe(quoteSchema)) dto: QuoteDto) {
    return this.staff.quote(dto);
  }

  @Post("checkout")
  @RequirePermission("cashier:checkout")
  @HttpCode(200)
  checkout(@Body(new ZodValidationPipe(checkoutSchema)) dto: CheckoutDto) {
    return this.staff.checkout(dto);
  }
}
