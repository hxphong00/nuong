import { Module } from "@nestjs/common";
import { OperationsService } from "./services/operations.service";
import { OperationsRepository } from "./repositories/operations.repository";

@Module({
  providers: [OperationsRepository, OperationsService],
  exports: [OperationsService],
})
export class OperationsModule {}
