import {
  Body, Controller, Get, Headers, HttpCode, HttpException, Param, Post, Req, UseGuards,
} from "@nestjs/common";
import { StaffGuard } from "../guards/staff.guard";
import { RequirePermission } from "../decorators/require-permission.decorator";
import type { StaffRequest } from "../types/staff-request.types";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { bearerToken } from "../../../common/utils/auth-header.util";
import { RolesService } from "../services/roles.service";
import { ROLE_PERMISSIONS } from "../types/staff.types";
import {
  createStaffSchema, staffActiveSchema, staffLoginSchema,
  type CreateStaffDto, type StaffActiveDto, type StaffLoginDto,
} from "../dto/roles.dto";

@Controller("api/staff/auth")
export class RolesController {
  private readonly failures = new Map<string, { count: number; until: number }>();
  constructor(private readonly roles: RolesService) {}

  @Post("login")
  @HttpCode(200)
  login(
    @Body(new ZodValidationPipe(staffLoginSchema)) dto: StaffLoginDto,
    @Req() request: { ip?: string },
  ) {
    const key = request.ip ?? "unknown";
    const now = Date.now();
    const entry = this.failures.get(key);
    if (entry && entry.until > now && entry.count >= 10)
      throw new HttpException("Đăng nhập sai quá nhiều lần. Hãy thử lại sau một phút.", 429);
    try {
      const result = this.roles.authenticateStaff(dto.username, dto.password);
      this.failures.delete(key);
      return result;
    } catch (error) {
      // Keep the per-process limiter bounded even under requests from many addresses.
      if (!this.failures.has(key) && this.failures.size >= 10000)
        this.failures.delete(this.failures.keys().next().value!);
      this.failures.set(key, entry && entry.until > now
        ? { count: entry.count + 1, until: entry.until }
        : { count: 1, until: now + 60000 });
      throw error;
    }
  }

  @Get("me")
  @UseGuards(StaffGuard)
  @RequirePermission("menu:read")
  me(@Req() request: StaffRequest) {
    return { staff: request.staff, permissions: [...ROLE_PERMISSIONS[request.staff.role]] };
  }

  @Post("logout")
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @RequirePermission("menu:read")
  logout(@Headers("authorization") header: string) {
    const token = bearerToken(header);
    this.roles.revokeToken(token);
    return { ok: true };
  }

  @Get("accounts")
  @UseGuards(StaffGuard)
  @RequirePermission("staff:manage")
  accounts() {
    return { accounts: this.roles.listStaff() };
  }

  @Post("accounts")
  @UseGuards(StaffGuard)
  @RequirePermission("staff:manage")
  create(@Body(new ZodValidationPipe(createStaffSchema)) dto: CreateStaffDto) {
    return this.roles.createStaff(dto.username, dto.display_name, dto.role, dto.password);
  }

  @Post("accounts/:id/active")
  @HttpCode(200)
  @UseGuards(StaffGuard)
  @RequirePermission("staff:manage")
  active(@Param("id") id: string, @Body(new ZodValidationPipe(staffActiveSchema)) dto: StaffActiveDto) {
    this.roles.setStaffActive(id, dto.active);
    return { ok: true };
  }
}
