import { globSync } from "node:fs";
import { spawnSync } from "node:child_process";
const group = process.argv[2] || "all";
const valid = ["all", "unit", "integration", "architecture"];
if (!valid.includes(group)) throw new Error("Unknown test group: " + group);
const files = globSync("dist/api/**/*.test.js").filter(
  (file) =>
    group === "all" ||
    file.includes("/tests/" + group + "/") ||
    (group === "architecture" && file.endsWith("/architecture.test.js")),
);
if (!files.length)
  throw new Error("No built tests for " + group + ". Run npm run build first.");
const result = spawnSync(process.execPath, ["--test", ...files], {
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
