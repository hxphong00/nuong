import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../infrastructure/database/database.service";
@Injectable()
export class HealthRepository {
  constructor(private readonly db: DatabaseService) {}
  ping() {
    this.db.get("SELECT 1");
  }
}
