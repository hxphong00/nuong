import { Module } from "@nestjs/common";
import { ShiftsService } from "./services/shifts.service";
import { ShiftsRepository } from "./repositories/shifts.repository";

import { ShiftsController } from "./controllers/shifts.controller";

@Module({
  controllers: [ShiftsController],
  providers: [ShiftsRepository, ShiftsService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
