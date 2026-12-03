import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { RequirePermission } from "../../roles/decorators/require-permission.decorator";
import { StaffGuard } from "../../roles/guards/staff.guard";
import {
  advanceOrderSchema,
  availabilitySchema,
  OpenTableDto,
  openTableSchema,
  printConfirmSchema,
  sessionSchema,
} from "../dto/dining.dto";
import { DiningService } from "../services/dining.service";

@UseGuards(StaffGuard)
@Controller("api/staff")
export class DiningStaffController {
  constructor(private readonly dining: DiningService) {}

  @Post("open")
  @RequirePermission("table:open")
  @HttpCode(200)
  open(@Body(new ZodValidationPipe(openTableSchema)) dto: OpenTableDto) {
    return this.dining.open(dto);
  }

  @Post("advance")
  @RequirePermission("order:advance")
  @HttpCode(200)
  advance(
    @Body(new ZodValidationPipe(advanceOrderSchema))
    dto: z.infer<typeof advanceOrderSchema>,
  ) {
    return this.dining.advance(dto.id, dto.status);
  }

  @Post("availability")
  @RequirePermission("menu:availability")
  @HttpCode(200)
  availability(
    @Body(new ZodValidationPipe(availabilitySchema))
    dto: z.infer<typeof availabilitySchema>,
  ) {
    return this.dining.setAvailability(dto.id, dto.available);
  }

  @Post("close-empty")
  @RequirePermission("table:close_empty")
  @HttpCode(200)
  closeEmpty(
    @Body(new ZodValidationPipe(sessionSchema))
    dto: z.infer<typeof sessionSchema>,
  ) {
    return this.dining.closeEmpty(dto.session);
  }

  @Post("print-confirm")
  @RequirePermission("kitchen:print_confirm")
  @HttpCode(200)
  confirmPrint(
    @Body(new ZodValidationPipe(printConfirmSchema))
    dto: z.infer<typeof printConfirmSchema>,
  ) {
    return this.dining.confirmPrint(dto.id);
  }
}
