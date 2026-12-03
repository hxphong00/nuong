import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Inject,
  UnauthorizedException,
} from "@nestjs/common";
import { RolesRepository } from "../repositories/roles.repository";
import {
  ROLES,
  ROLE_PERMISSIONS,
  type Account,
  type Role,
  type Staff,
} from "../types/staff.types";
import {
  hashPassword,
  verifyPassword,
  matchesKey,
  newStaffId,
  newStaffToken,
} from "../utils/credentials.util";

import { utcTimestampSeconds } from "../../../common/utils/date-time.util";
import { bearerToken } from "../../../common/utils/auth-header.util";

@Injectable()
export class RolesService {
  constructor(
    @Inject(RolesRepository)
    private readonly accounts: Pick<RolesRepository, keyof RolesRepository>,
  ) {}

  createStaff(
    username: unknown,
    displayName: unknown,
    role: unknown,
    password: unknown,
  ): Account {
    if (
      typeof username !== "string" ||
      !username ||
      /[^a-z0-9_-]/i.test(username)
    )
      throw new BadRequestException(
        "Tên đăng nhập chỉ được gồm chữ cái ASCII, chữ số, dấu gạch dưới hoặc gạch ngang",
      );
    if (typeof displayName !== "string" || !displayName.trim())
      throw new BadRequestException("Tên hiển thị không được để trống");
    if (!ROLES.some((r) => r === role))
      throw new BadRequestException("Vai trò nhân viên không hợp lệ");
    if (typeof password !== "string" || [...password].length < 6)
      throw new BadRequestException("Mật khẩu phải có ít nhất 6 ký tự");
    const staff: Account = {
      id: newStaffId(),
      username,
      display_name: displayName.trim(),
      role: role as Role,
      active: 1,
      created_at: utcTimestampSeconds(),
    };
    if (!this.accounts.createAccount(staff, hashPassword(password)))
      throw new BadRequestException("Tên đăng nhập đã tồn tại");
    return staff;
  }

  authenticateStaff(username: unknown, password: unknown) {
    const row =
      typeof username === "string"
        ? this.accounts.findByUsername(username)
        : undefined;
    if (
      typeof password !== "string" ||
      !row ||
      !verifyPassword(password, row.password_hash)
    )
      throw new UnauthorizedException("Sai tên đăng nhập hoặc mật khẩu");
    if (row.active !== 1)
      throw new UnauthorizedException("Tài khoản nhân viên đã bị vô hiệu hóa");
    const token = newStaffToken();
    this.accounts.issueToken(token, row.id, utcTimestampSeconds());
    const { id, username: name, display_name, role } = row;
    return { token, staff: { id, username: name, display_name, role } };
  }

  revokeToken(token: unknown): boolean {
    return (
      typeof token === "string" &&
      token.length > 0 &&
      this.accounts.revokeToken(token)
    );
  }

  setStaffActive(staffId: string, active: boolean) {
    if (!this.accounts.setActive(staffId, active))
      throw new BadRequestException("Không tìm thấy tài khoản nhân viên");
  }

  listStaff() {
    return this.accounts.listAccounts();
  }

  authorize(
    header: unknown,
    permission: string,
    masterKey?: string | null,
  ): Staff {
    const token = bearerToken(header);
    if (masterKey && token && matchesKey(token, masterKey)) {
      return {
        id: "master",
        username: "master",
        display_name: "Quản lý chính",
        role: "manager",
      };
    }
    const actor = token ? this.accounts.lookupActiveToken(token) : undefined;
    if (!actor)
      throw new UnauthorizedException("Cần đăng nhập nhân viên hợp lệ");
    if (!ROLE_PERMISSIONS[actor.role].has(permission))
      throw new ForbiddenException(
        "Tài khoản không có quyền thực hiện thao tác này",
      );
    return { ...actor };
  }
}
