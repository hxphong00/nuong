import { Injectable } from "@nestjs/common";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PrintTransport } from "../types/printing.types";
@Injectable()
export class CupsTransport extends PrintTransport {
  async check(queue: string) {
    await promisify(execFile)("lpstat", ["-p", queue], { timeout: 10000 });
  }
  submit(queue: string, title: string, text: string) {
    return new Promise<string>((resolve, reject) => {
      const child = execFile(
        "lp",
        ["-d", queue, "-t", title],
        { timeout: 20000 },
        (error, stdout) => (error ? reject(error) : resolve(stdout.trim())),
      );
      child.stdin?.end(text);
    });
  }
}
