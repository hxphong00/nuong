import { Module } from "@nestjs/common";
import { OperationsModule } from "../operations/operations.module";
import { AdminController } from "./controllers/admin.controller";
import { AdminService } from "./services/admin.service";
import { AdminRepository } from "./repositories/admin.repository";

@Module({
  imports: [OperationsModule],
  controllers: [AdminController],
  providers: [AdminRepository, AdminService],
  exports: [AdminService],
})
export class AdminModule {}
