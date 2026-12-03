import { Injectable } from "@nestjs/common";
import { UnitOfWork } from "../../../infrastructure/database/unit-of-work.service";
import { PrintingRepository } from "../repositories/printing.repository";
import { PrintTransport } from "../types/printing.types";
import { formatPrintSlip } from "../utils/print-slip.util";
@Injectable()
export class PrintingService {
  constructor(
    private readonly repository: PrintingRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly transport: PrintTransport,
  ) {}
  async dispatchOne(queue: string) {
    const job = this.unitOfWork.transaction(() => {
      const pending = this.repository.nextPending();
      if (pending) this.repository.markSending(pending.id);
      return pending;
    });
    if (!job) return false;
    let state: "spooled" | "uncertain" = "spooled",
      detail = "";
    try {
      detail = (
        await this.transport.submit(
          queue,
          "Bep " + job.id,
          formatPrintSlip(job),
        )
      ).slice(0, 200);
    } catch (error) {
      state = "uncertain";
      detail = String(error).slice(0, 200);
    }
    this.unitOfWork.transaction(() =>
      this.repository.recordResult(job.id, state, detail),
    );
    return true;
  }
  checkQueue(queue: string) {
    return this.transport.check(queue);
  }
  recoverInterrupted() {
    this.unitOfWork.transaction(() => this.repository.recoverInterrupted());
  }
}
