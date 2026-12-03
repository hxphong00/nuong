import { ApiExceptionFilter } from "./common/filters/api-exception.filter";
import { loadStaffCredential } from "./common/utils/credentials.util";
import { guestUrl } from "./common/utils/guest-url.util";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Response, Request, static as serveStatic } from "express";
import helmet from "helmet";
import { resolve } from "node:path";
import { AppModule } from "./app.module";

async function bootstrap() {
  guestUrl();
  loadStaffCredential();
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  app.use((req: Request, res: Response, next: () => void) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });
  app.use(
    serveStatic(resolve(__dirname, "../web"), {
      index: false,
      redirect: false,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.listen(
    Number(process.env.PORT || 8077),
    process.env.HOST || "0.0.0.0",
  );
}
bootstrap().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
