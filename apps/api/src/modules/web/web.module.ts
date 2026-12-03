import { Module } from "@nestjs/common";
import { WebController } from "./controllers/web.controller";
@Module({ controllers: [WebController] })
export class WebModule {}
