import { Injectable } from "@nestjs/common";
import { HealthRepository } from "../repositories/health.repository";
@Injectable()
export class HealthService {
  constructor(private readonly repository: HealthRepository) {}
  check() {
    this.repository.ping();
    return { status: "ok" };
  }
}
