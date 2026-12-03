import { cp, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = new URL("../dist/web/", import.meta.url);
await mkdir(output, { recursive: true });
await cp(new URL("../apps/web/public/", import.meta.url), output, {
  recursive: true,
});
await build({
  absWorkingDir: root,
  entryPoints: ["apps/web/src/app/bootstrap.ts"],
  bundle: true,
  outfile: "dist/web/app.js",
  platform: "browser",
  target: "es2022",
  logLevel: "info",
});
