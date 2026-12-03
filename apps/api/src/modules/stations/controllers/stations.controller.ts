import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { StaffGuard } from "../../roles/guards/staff.guard";
import { RequirePermission } from "../../roles/decorators/require-permission.decorator";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { stationAdvanceSchema, stationAssignmentSchema, stationIdSchema, stationRouteSchema, stationTicketsQuerySchema } from "../dto/stations.dto";
import { StationsService } from "../services/stations.service";

@UseGuards(StaffGuard)
@RequirePermission("kitchen:view")
@Controller("api/staff/stations")
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Get()
  list() { return this.stations.listStations(); }

  @Get("tickets")
  tickets(@Query(new ZodValidationPipe(stationTicketsQuerySchema)) query: z.infer<typeof stationTicketsQuerySchema>) {
    return this.stations.listStationTickets(query.stationId ?? null, query.sessionId ?? null);
  }

  @Post("route")
  @HttpCode(200)
  @RequirePermission("kitchen:advance")
  route(@Body(new ZodValidationPipe(stationRouteSchema)) dto: z.infer<typeof stationRouteSchema>) {
    return this.stations.routeOrder(dto.orderId);
  }

  @Post("advance")
  @HttpCode(200)
  @RequirePermission("order:advance")
  advance(@Body(new ZodValidationPipe(stationAdvanceSchema)) dto: z.infer<typeof stationAdvanceSchema>) {
    this.stations.advanceStationTicket(dto.ticketId, dto.status);
    return { ok: true };
  }

  @Get("slip/:ticketId")
  slip(@Param("ticketId", new ZodValidationPipe(stationIdSchema)) ticketId: string) {
    return { text: this.stations.formatStationSlip(ticketId) };
  }

  @Get("product/:productId")
  @RequirePermission("admin:manage")
  product(@Param("productId", new ZodValidationPipe(stationIdSchema)) productId: string) {
    return { stationId: this.stations.getProductStation(productId) };
  }

  @Post("assignment")
  @HttpCode(200)
  @RequirePermission("admin:manage")
  assignment(@Body(new ZodValidationPipe(stationAssignmentSchema)) dto: z.infer<typeof stationAssignmentSchema>) {
    this.stations.setProductStation(dto.productId, dto.stationId);
    return { ok: true };
  }
}
