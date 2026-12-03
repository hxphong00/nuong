import { copyFileSync } from "node:fs";
copyFileSync(
  "apps/api/src/infrastructure/database/schema.sql",
  "dist/api/infrastructure/database/schema.sql",
);
