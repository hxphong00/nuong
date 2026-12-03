import { SetMetadata } from "@nestjs/common";

export const STAFF_PERMISSION = "staff:permission";
export const RequirePermission = (permission: string) => SetMetadata(STAFF_PERMISSION, permission);
