import { Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { StaffGuard } from "../../roles/guards/staff.guard";
import { RequirePermission } from "../../roles/decorators/require-permission.decorator";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import type { StaffRequest } from "../../roles/types/staff-request.types";
import { cashMovementSchema, closeShiftSchema, openShiftSchema, refundSchema, shiftIdSchema } from "../dto/shifts.dto";
import { ShiftsService } from "../services/shifts.service";


@UseGuards(StaffGuard)
@RequirePermission("shift:manage")
@Controller("api/staff/shifts")
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get("current")
  current(@Res() response: Response) { response.json(this.shifts.currentShift()); }

  @Get(":id")
  summary(@Param("id", new ZodValidationPipe(shiftIdSchema)) id: string) {
    return this.shifts.shiftSummary(id);
  }

  @Post("open")
  @HttpCode(200)
  open(@Body(new ZodValidationPipe(openShiftSchema)) dto: z.infer<typeof openShiftSchema>, @Req() request: StaffRequest) {
    return this.shifts.openShift(request.staff?.username ?? dto.openedBy, dto.openingCash);
  }

  @Post("movements")
  @HttpCode(200)
  movement(@Body(new ZodValidationPipe(cashMovementSchema)) dto: z.infer<typeof cashMovementSchema>, @Req() request: StaffRequest) {
    return this.shifts.recordCashMovement(dto.kind, dto.amount, dto.reason, request.staff?.username ?? dto.createdBy);
  }

  @Post("close")
  @HttpCode(200)
  close(@Body(new ZodValidationPipe(closeShiftSchema)) dto: z.infer<typeof closeShiftSchema>, @Req() request: StaffRequest) {
    return this.shifts.closeShift(request.staff?.username ?? dto.closedBy, dto.actualCash, dto.varianceNote);
  }

  @Post("refunds")
  @HttpCode(200)
  @RequirePermission("refund:approve")
  refund(@Body(new ZodValidationPipe(refundSchema)) dto: z.infer<typeof refundSchema>, @Req() request: StaffRequest) {
    return this.shifts.createRefund(dto.receiptId, dto.amount, dto.reason, dto.requestedBy, request.staff?.username ?? dto.approvedBy, dto.requestId);
  }
}
