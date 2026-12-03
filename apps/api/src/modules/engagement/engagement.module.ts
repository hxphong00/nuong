import { Module } from "@nestjs/common";
import { EngagementController } from "./controllers/engagement.controller";
import { EngagementService } from "./services/engagement.service";
import { EngagementRepository } from "./repositories/engagement.repository";

@Module({
  controllers: [EngagementController],
  providers: [EngagementRepository, EngagementService],
  exports: [EngagementService],
})
export class EngagementModule {}
