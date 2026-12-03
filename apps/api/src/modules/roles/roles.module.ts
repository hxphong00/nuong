import { Global, Module } from "@nestjs/common";
import { RolesRepository } from "./repositories/roles.repository";
import { RolesService } from "./services/roles.service";

import { RolesController } from "./controllers/roles.controller";
import { StaffGuard } from "./guards/staff.guard";

@Global()
@Module({
  controllers: [RolesController],
  providers: [RolesRepository, RolesService, StaffGuard],
  exports: [RolesService, StaffGuard],
})
export class RolesModule {}
