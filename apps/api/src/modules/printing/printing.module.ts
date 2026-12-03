import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { PrintTransport } from "./types/printing.types";
import { CupsTransport } from "./adapters/cups.transport";
import { PrintingRepository } from "./repositories/printing.repository";
import { PrintingService } from "./services/printing.service";
@Module({
  imports: [DatabaseModule],
  providers: [
    PrintingRepository,
    PrintingService,
    { provide: PrintTransport, useClass: CupsTransport },
  ],
  exports: [PrintingService],
})
export class PrintingModule {}
