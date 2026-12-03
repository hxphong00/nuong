import { DatabaseSync, backup } from "node:sqlite";
import { mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, join } from "node:path";
const source = resolve(process.argv[2] || ".local/restaurant.sqlite3");
if (!existsSync(source))
  throw new Error("Không tìm thấy SQLite nguồn: " + source);
await mkdir(".local/backups", { recursive: true, mode: 0o700 });
const snapshot = resolve(
  ".local/backups/restaurant-" + Date.now() + ".sqlite3",
);
const db = new DatabaseSync(source, { readOnly: true });
try {
  await backup(db, snapshot);
} finally {
  db.close();
}
const run = (args, options = {}) => {
  const result = spawnSync("docker", args, { stdio: "inherit", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error("Docker không hoàn thành: " + args.join(" "));
};
run(["compose", "stop", "app", "printer"]);
// Fail instead of overwriting any existing restaurant database in the volume.
run(
  [
    "compose",
    "run",
    "--rm",
    "--no-deps",
    "-T",
    "--user",
    "root",
    "--entrypoint",
    "sh",
    "app",
    "-ec",
    'test ! -e /data/restaurant.sqlite3 || { echo "Volume đã có dữ liệu. Giữ nguyên tệp hiện có." >&2; exit 1; }; umask 077; cat > /data/restaurant.sqlite3; chown node:node /data/restaurant.sqlite3',
  ],
  { input: await readFile(snapshot), stdio: ["pipe", "inherit", "inherit"] },
);
const keyPath = join(resolve(".local"), "staff.key");
if (existsSync(keyPath))
  run(
    [
      "compose",
      "run",
      "--rm",
      "--no-deps",
      "-T",
      "--user",
      "root",
      "--entrypoint",
      "sh",
      "app",
      "-ec",
      "test ! -e /data/staff.key; umask 077; cat > /data/staff.key; chown node:node /data/staff.key",
    ],
    { input: await readFile(keyPath), stdio: ["pipe", "inherit", "inherit"] },
  );
console.log(
  "Đã nhập snapshot. Khởi động bằng docker compose up -d. Bản sao lưu: " +
    snapshot,
);
