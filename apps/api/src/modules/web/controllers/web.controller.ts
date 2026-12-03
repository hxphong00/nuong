import { Controller, Get, Res } from "@nestjs/common";
import { Response } from "express";
import { resolve } from "node:path";

@Controller()
export class WebController {
  @Get(["/", "/staff"])
  index(@Res() response: Response) {
    response.sendFile(resolve(__dirname, "../../../../web/index.html"));
  }
}
