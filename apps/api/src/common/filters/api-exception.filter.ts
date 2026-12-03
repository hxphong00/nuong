import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { Response } from "express";
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const details = error.getResponse();
      const issues =
        typeof details === "object" && "issues" in details
          ? details.issues
          : undefined;
      const recent = typeof details === "object" && details !== null &&
        "code" in details && details.code === "RECENT_ORDER_CONFIRMATION"
        ? details as { code: string; recentItems?: unknown; recentOrderIds?: unknown } : undefined;
      return response
        .status(error.getStatus())
        .json({
          error: error.message,
          ...(issues ? { issues } : {}),
          ...(recent ? { code: recent.code, recentItems: recent.recentItems, recentOrderIds: recent.recentOrderIds } : {}),
        });
    }
    const code = (error as NodeJS.ErrnoException)?.code;
    if ((error as { errcode?: number })?.errcode === 5)
      return response
        .status(503)
        .json({ error: "Cơ sở dữ liệu đang bận. Hãy thử lại." });
    const parserStatus = (error as { status?: number })?.status;
    if (error instanceof SyntaxError && parserStatus === 400)
      return response.status(400).json({ error: "Yêu cầu JSON không hợp lệ" });
    if (parserStatus === 413)
      return response
        .status(413)
        .json({ error: "Yêu cầu vượt kích thước cho phép" });
    if (code?.startsWith("ERR_SQLITE") || error instanceof TypeError)
      return response
        .status(400)
        .json({ error: "Yêu cầu hoặc dữ liệu không hợp lệ" });
    console.error(error);
    response
      .status(500)
      .json({ error: "Không thể xử lý yêu cầu. Vui lòng thử lại." });
  }
}
