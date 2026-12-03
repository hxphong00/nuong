import { z } from "zod";
import { ROLES } from "../types/staff.types";
export const staffLoginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});
export const createStaffSchema = z.object({
  username: z.string().min(1).max(64),
  display_name: z.string().trim().min(1).max(100),
  role: z.enum(ROLES),
  password: z.string().min(6).max(256),
});
export const staffActiveSchema = z.object({ active: z.boolean() });
export type StaffLoginDto = z.infer<typeof staffLoginSchema>;
export type CreateStaffDto = z.infer<typeof createStaffSchema>;
export type StaffActiveDto = z.infer<typeof staffActiveSchema>;
