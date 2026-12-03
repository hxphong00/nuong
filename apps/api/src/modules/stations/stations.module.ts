import { Module } from "@nestjs/common";
import { StationsRepository } from "./repositories/stations.repository";
import { StationsService } from "./services/stations.service";

import { StationsController } from "./controllers/stations.controller";

@Module({
  controllers: [StationsController],
  providers: [StationsRepository, StationsService],
  exports: [StationsService],
})
export class StationsModule {}
