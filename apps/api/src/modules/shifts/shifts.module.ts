import { Module } from "@nestjs/common";
import { ShiftsService } from "./services/shifts.service";
import { ShiftsRepository } from "./repositories/shifts.repository";

@Module({
  providers: [ShiftsRepository, ShiftsService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
