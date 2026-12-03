import { Controller, Get } from "@nestjs/common";
import { HealthService } from "../services/health.service";
@Controller("api")
export class HealthController {
  constructor(private readonly health: HealthService) {}
  @Get("health")
  healthCheck() {
    return this.health.check();
  }
}
