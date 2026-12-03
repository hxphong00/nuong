import { networkInterfaces } from "node:os";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const content = existsSync(".env") ? readFileSync(".env", "utf8") : "";
const settings = parseEnv(content);
const port = process.env.PORT || settings.PORT || "8077";
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)
  throw new Error("PORT phải nằm trong khoảng 1–65535.");
let publicUrl = process.env.NUONG_PUBLIC_URL?.trim() || settings.NUONG_PUBLIC_URL?.trim();
if (!publicUrl) {
  // Reading a route does not send traffic. Prefer the network used by the host.
  const route = spawnSync("ip", ["-4", "route", "get", "1.1.1.1"], { encoding: "utf8" });
  const preferred = /\bsrc\s+(\d+\.\d+\.\d+\.\d+)/.exec(route.stdout || "")?.[1];
  const addresses = Object.entries(networkInterfaces()).flatMap(([name, entries]) =>
    /^(docker|br-|veth|virbr|tun|tap|tailscale|wg|zt)/i.test(name) ? [] :
      (entries || []).filter(a => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")).map(a => a.address));
  const address = addresses.includes(preferred) ? preferred : addresses[0];
  if (!address) throw new Error("Chưa tìm thấy địa chỉ mạng. Kết nối mạng quán rồi chạy lại, hoặc đặt NUONG_PUBLIC_URL trong .env.");
  publicUrl = `http://${address}:${port}`;
}
const url = new URL(publicUrl);
if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
  throw new Error("NUONG_PUBLIC_URL phải là địa chỉ http(s) của quán, không có đường dẫn hoặc mật khẩu.");
const line = `NUONG_PUBLIC_URL=${url.origin}`;
const next = /^\s*NUONG_PUBLIC_URL\s*=/m.test(content)
  ? content.replace(/^\s*NUONG_PUBLIC_URL\s*=.*$/m, line)
  : content + (content && !content.endsWith("\n") ? "\n" : "") + line + "\n";
writeFileSync(".env", next, { mode: 0o600 });
console.log(`Địa chỉ khách: ${url.origin}`);
console.log(`Quầy nhân viên: ${url.origin}/staff`);
if (!process.argv.includes("--configure-only")) {
  const result = spawnSync("docker", ["compose", "up", "--build", "-d", "--wait"], {
    stdio: "inherit", env: { ...process.env, NUONG_PUBLIC_URL: url.origin },
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
