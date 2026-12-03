import { Module } from "@nestjs/common";
import { HealthRepository } from "./repositories/health.repository";
import { HealthService } from "./services/health.service";
import { HealthController } from "./controllers/health.controller";
@Module({
  controllers: [HealthController],
  providers: [HealthRepository, HealthService],
})
export class HealthModule {}
