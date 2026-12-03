import { Module } from "@nestjs/common";
import { RolesRepository } from "./repositories/roles.repository";
import { RolesService } from "./services/roles.service";

@Module({
  providers: [RolesRepository, RolesService],
  exports: [RolesService, RolesRepository],
})
export class RolesModule {}
