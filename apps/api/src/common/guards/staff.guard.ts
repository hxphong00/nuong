import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";

export function staffAuthorized(header: string | undefined): boolean {
  if (!process.env.NUONG_STAFF_KEY?.trim()) return false;
  const expected = Buffer.from("Bearer " + process.env.NUONG_STAFF_KEY);
  const actual = Buffer.from(header || "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
@Injectable()
export class StaffGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (
      !staffAuthorized(
        context.switchToHttp().getRequest().headers.authorization,
      )
    )
      throw new UnauthorizedException("Cần mã nhân viên");
    return true;
  }
}
