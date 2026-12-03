import { Module } from "@nestjs/common";
import { DiningRepository } from "./repositories/dining.repository";
import { DiningService } from "./services/dining.service";
import { DiningController } from "./controllers/dining.controller";
import { DiningStaffController } from "./controllers/dining-staff.controller";
import { StationsModule } from "../stations/stations.module";
@Module({
  imports: [StationsModule],
  controllers: [DiningController, DiningStaffController],
  providers: [DiningRepository, DiningService],
  exports: [DiningService],
})
export class DiningModule {}
