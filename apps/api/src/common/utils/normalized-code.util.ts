import { BadRequestException } from "@nestjs/common";

/** Normalizes member and voucher codes across modules while keeping their validation contract. */
export function normalizeCode(input: unknown, label: string): string | null {
  if (input == null) return null;
  if (typeof input !== "string")
    throw new BadRequestException(`${label} phải là chuỗi ký tự.`);
  const code = input.trim();
  if (!code) return null;
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(code)) {
    throw new BadRequestException(
      `${label} chỉ gồm 1–32 chữ cái không dấu, chữ số, dấu gạch ngang hoặc gạch dưới.`,
    );
  }
  return code.toUpperCase();
}
