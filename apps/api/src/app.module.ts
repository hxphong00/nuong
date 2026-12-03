import { Module } from "@nestjs/common";
import { DatabaseModule } from "./infrastructure/database/database.module";
import { DiningModule } from "./modules/dining/dining.module";
import { StaffModule } from "./modules/staff/staff.module";
import { OperationsModule } from "./modules/operations/operations.module";
import { AdminModule } from "./modules/admin/admin.module";
import { EngagementModule } from "./modules/engagement/engagement.module";
import { RolesModule } from "./modules/roles/roles.module";
import { ShiftsModule } from "./modules/shifts/shifts.module";
import { StationsModule } from "./modules/stations/stations.module";
import { HealthModule } from "./modules/health/health.module";
import { WebModule } from "./modules/web/web.module";
@Module({
  imports: [
    DatabaseModule,
    DiningModule,
    StaffModule,
    OperationsModule,
    AdminModule,
    EngagementModule,
    RolesModule,
    ShiftsModule,
    StationsModule,
    HealthModule,
    WebModule,
  ],
})
export class AppModule {}
