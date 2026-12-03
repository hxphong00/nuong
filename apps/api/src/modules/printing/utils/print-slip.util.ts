import { PrintJob } from "../types/printing.types";
export function formatPrintSlip(job: PrintJob) {
  return [
    `BẾP • ${job.table}`,
    `Phiếu ${job.id}`,
    job.createdAt,
    "",
    ...job.items.map((item) => `${item.qty} x ${item.name}`),
    "",
    job.note,
    "\n",
  ].join("\n");
}
