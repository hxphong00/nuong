import { Module } from "@nestjs/common";
import { DiningRepository } from "./repositories/dining.repository";
import { DiningService } from "./services/dining.service";
import { DiningController } from "./controllers/dining.controller";
@Module({
  controllers: [DiningController],
  providers: [DiningRepository, DiningService],
  exports: [DiningService],
})
export class DiningModule {}
