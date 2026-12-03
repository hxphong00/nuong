import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { StaffGuard } from "../../../common/guards/staff.guard";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { DiningService } from "../../dining/services/dining.service";
import {
  advanceOrderSchema,
  availabilitySchema,
  OpenTableDto,
  openTableSchema,
  printConfirmSchema,
  sessionSchema,
} from "../../dining/dto/dining.dto";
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
  constructor(
    private readonly staff: StaffService,
    private readonly dining: DiningService,
  ) {}
  @Get("dashboard")
  dashboard() {
    return this.staff.dashboard();
  }
  @Get("balance")
  balance(
    @Query(new ZodValidationPipe(memberQuerySchema))
    query: z.infer<typeof memberQuerySchema>,
  ) {
    return this.staff.balance(query.member);
  }
  @Post("open")
  @HttpCode(200)
  open(@Body(new ZodValidationPipe(openTableSchema)) dto: OpenTableDto) {
    return this.dining.open(dto);
  }
  @Post("advance")
  @HttpCode(200)
  advance(
    @Body(new ZodValidationPipe(advanceOrderSchema))
    dto: z.infer<typeof advanceOrderSchema>,
  ) {
    return this.dining.advance(dto.id, dto.status);
  }
  @Post("availability")
  @HttpCode(200)
  availability(
    @Body(new ZodValidationPipe(availabilitySchema))
    dto: z.infer<typeof availabilitySchema>,
  ) {
    return this.dining.setAvailability(dto.id, dto.available);
  }
  @Post("quote")
  @HttpCode(200)
  quote(@Body(new ZodValidationPipe(quoteSchema)) dto: QuoteDto) {
    return this.staff.quote(dto);
  }
  @Post("checkout")
  @HttpCode(200)
  checkout(@Body(new ZodValidationPipe(checkoutSchema)) dto: CheckoutDto) {
    return this.staff.checkout(dto);
  }
  @Post("close-empty")
  @HttpCode(200)
  closeEmpty(
    @Body(new ZodValidationPipe(sessionSchema))
    dto: z.infer<typeof sessionSchema>,
  ) {
    return this.dining.closeEmpty(dto.session);
  }
  @Post("print-confirm")
  @HttpCode(200)
  confirmPrint(
    @Body(new ZodValidationPipe(printConfirmSchema))
    dto: z.infer<typeof printConfirmSchema>,
  ) {
    return this.dining.confirmPrint(dto.id);
  }
}
