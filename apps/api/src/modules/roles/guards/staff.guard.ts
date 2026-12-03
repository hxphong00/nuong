import {
  CanActivate, ExecutionContext, Injectable, Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { secretsEqual } from "../../../common/utils/crypto.util";
import { RolesService } from "../services/roles.service";
import type { StaffRequest } from "../types/staff-request.types";
import { STAFF_PERMISSION } from "../decorators/require-permission.decorator";

export function staffAuthorized(header: string | undefined): boolean {
  if (!process.env.NUONG_STAFF_KEY?.trim()) return false;
  return secretsEqual(header || "", "Bearer " + process.env.NUONG_STAFF_KEY);
}
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(@Optional() private readonly roles?: RolesService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    if (this.roles) {
      // Unannotated internal endpoints remain restricted to managers.
      const reflector = new Reflector();
      let permission = reflector.getAllAndOverride<string>(STAFF_PERMISSION, [
        context.getHandler(), context.getClass(),
      ]) ?? "staff:manage";
      // Serving an order belongs to waiters; cooking transitions belong to the kitchen.
      if (permission === "order:advance")
        permission = request.body?.status === "served" ? "order:serve" : "kitchen:advance";
      request.staff = this.roles.authorize(
        request.headers.authorization, permission, process.env.NUONG_STAFF_KEY,
      );
      return true;
    }
    if (!staffAuthorized(request.headers.authorization))
      throw new UnauthorizedException("Cần mã nhân viên");
    request.staff = { id: "master", username: "master", display_name: "Quản lý chính", role: "manager" };
    return true;
  }
}
