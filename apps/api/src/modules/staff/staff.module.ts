import { Module } from "@nestjs/common";
import { DiningModule } from "../dining/dining.module";
import { OperationsModule } from "../operations/operations.module";
import { StaffController } from "./controllers/staff.controller";
import { StaffService } from "./services/staff.service";
@Module({
  imports: [DiningModule, OperationsModule],
  controllers: [StaffController],
  providers: [StaffService],
})
export class StaffModule {}
