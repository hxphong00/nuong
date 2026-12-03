import type { Staff } from "./staff.types";

/** HTTP context populated by StaffGuard before an authenticated controller runs. */
export interface StaffRequest {
  headers: { authorization?: string };
  staff: Staff;
  body?: { status?: unknown };
}
