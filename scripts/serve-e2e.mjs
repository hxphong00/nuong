import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
const directory = await mkdtemp(join(tmpdir(), "bep-than-e2e-"));
const child = spawn(process.execPath, ["dist/api/main.js"], {
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: "18077",
    HOST: "127.0.0.1",
    DATABASE_PATH: join(directory, "qa.sqlite3"),
    NUONG_STAFF_KEY: "e2e-staff",
  },
});
let closing = false;
async function close(code = 0) {
  if (closing) return;
  closing = true;
  await rm(directory, { recursive: true, force: true });
  process.exitCode = code;
}
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => child.kill("SIGTERM"));
child.on("exit", (code) => void close(code ?? 0));
child.on("error", (error) => {
  console.error(error);
  void close(1);
});
