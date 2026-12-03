import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  UseGuards,
} from "@nestjs/common";
import { StaffGuard } from "../../roles/guards/staff.guard";
import { RequirePermission } from "../../roles/decorators/require-permission.decorator";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { EngagementService } from "../services/engagement.service";
import {
  bookingStateSchema,
  mealReviewSchema,
  requestIdSchema,
  reservationSchema,
  serviceRequestSchema,
  type BookingStateDto,
  type MealReviewDto,
  type RequestIdDto,
  type ReservationDto,
  type ServiceRequestDto,
} from "../dto/engagement.dto";

@Controller("api/engage")
export class EngagementController {
  constructor(private readonly service: EngagementService) {}

  @Post("reserve")
  @HttpCode(200)
  reserve(
    @Body(new ZodValidationPipe(reservationSchema)) body: ReservationDto,
  ) {
    return this.service.reserve(body);
  }
  @Get("requests")
  requests(@Headers("x-table-token") token = "") {
    return this.service.requests(token);
  }

  @Post("requests")
  @HttpCode(200)
  request(
    @Headers("x-table-token") token = "",
    @Body(new ZodValidationPipe(serviceRequestSchema)) body: ServiceRequestDto,
  ) {
    return this.service.request(token, body);
  }
  @Get("receipt")
  receipt(@Headers("x-table-token") token = "") {
    return this.service.guestReceipt(token);
  }

  @Post("receipt")
  @HttpCode(200)
  review(
    @Headers("x-table-token") token = "",
    @Body(new ZodValidationPipe(mealReviewSchema)) body: MealReviewDto,
  ) {
    return this.service.review(token, body);
  }
  @UseGuards(StaffGuard)
  @Get("queue")
  @RequirePermission("engage:manage")
  queue() {
    return this.service.staffQueue();
  }

  @UseGuards(StaffGuard)
  @Post("booking-state")
  @RequirePermission("engage:manage")
  @HttpCode(200)
  changeBookingState(
    @Body(new ZodValidationPipe(bookingStateSchema)) body: BookingStateDto,
  ) {
    return this.service.changeBookingState(body);
  }
  @UseGuards(StaffGuard)
  @Post("resolve")
  @RequirePermission("engage:manage")
  @HttpCode(200)
  resolve(@Body(new ZodValidationPipe(requestIdSchema)) body: RequestIdDto) {
    return this.service.resolveRequest(body.id);
  }
}
