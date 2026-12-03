import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { setTimeout as delay } from "node:timers/promises";
import { PrintingModule } from "./modules/printing/printing.module";
import { PrintingService } from "./modules/printing/services/printing.service";
async function main() {
  const queue = process.env.PRINTER_QUEUE;
  if (!queue || !/^[a-zA-Z0-9_./:-]+$/.test(queue))
    throw new Error("Valid PRINTER_QUEUE is required");
  const app = await NestFactory.createApplicationContext(PrintingModule);
  const printer = app.get(PrintingService);
  let running = true;
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => {
      running = false;
    });
  try {
    if (process.argv.includes("--recover")) printer.recoverInterrupted();
    await printer.checkQueue(queue);
    while (running) if (!(await printer.dispatchOne(queue))) await delay(2000);
  } finally {
    await app.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
