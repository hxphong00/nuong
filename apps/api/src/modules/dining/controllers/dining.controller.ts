import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
} from "@nestjs/common";
import { DiningService } from "../services/dining.service";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import {
  EnterTableDto,
  enterTableSchema,
  JoinTableDto,
  joinTableSchema,
  OrderDto,
  orderSchema,
} from "../dto/dining.dto";
@Controller("api")
export class DiningController {
  constructor(private readonly dining: DiningService) {}
  @Get("menu")
  menu(@Headers("x-table-token") token = "") {
    const session = this.dining.session(token);
    return {
      table: session.table_id,
      menu: this.dining.menu(session.id),
      tickets: this.dining.tickets(session.id),
    };
  }
  @Post("table/enter")
  @HttpCode(200)
  enter(@Body(new ZodValidationPipe(enterTableSchema)) dto: EnterTableDto) {
    return this.dining.enter(dto);
  }
  @Post("join")
  @HttpCode(200)
  join(@Body(new ZodValidationPipe(joinTableSchema)) dto: JoinTableDto) {
    const result = this.dining.join(dto);
    if ("error" in result) throw new BadRequestException(result.error);
    return result;
  }
  @Post("order")
  @HttpCode(200)
  order(
    @Headers("x-table-token") token = "",
    @Body(new ZodValidationPipe(orderSchema)) dto: OrderDto,
  ) {
    return this.dining.order(token, dto);
  }
}
