import { Module } from "@nestjs/common";
import { StationsRepository } from "./repositories/stations.repository";
import { StationsService } from "./services/stations.service";

@Module({
  providers: [StationsRepository, StationsService],
  exports: [StationsService],
})
export class StationsModule {}
