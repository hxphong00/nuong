import { z } from "zod";

function text(label: string, max: number, min = 1) {
  const error = `${label} cần có từ ${min} đến ${max} ký tự.`;
  return z
    .string({ error })
    .trim()
    .refine((v) => [...v].length >= min && [...v].length <= max, error);
}
function amount(label: string, minimum = 0) {
  const error = `${label} phải là số nguyên từ ${minimum} đến 1.000.000.000.`;
  return z
    .number({ error })
    .int({ error })
    .min(minimum, { error })
    .max(1_000_000_000, { error });
}
const flag = z.boolean({ error: "Trạng thái cần mang giá trị bật hoặc tắt." });
export const productSchema = z.object({
  name: text("Tên món", 100),
  category: text("Tên nhóm", 60),
  description: text("Mô tả", 500, 0),
  price: amount("Giá món"),
  available: flag,
});
export const updateProductSchema = productSchema.extend({
  id: text("Mã món", 64),
});
export const voucherSchema = z.object({
  code: z
    .string({ error: "Nhập mã voucher." })
    .trim()
    .min(1, "Nhập mã voucher."),
  discount: amount("Mức giảm", 1),
  minimum: amount("Đơn tối thiểu"),
  max_uses: amount("Hạn mức lượt", 1),
  active: flag,
});
export const receiptSchema = z.object({
  id: z.string().trim().min(1, "Không tìm thấy phiếu thu."),
});
export const receiptListSchema = z.object({
  q: text("Từ khóa", 64, 0).optional(),
  before: z
    .string()
    .trim()
    .refine(
      (s) =>
        /^\+?\d{1,19}$/.test(s) &&
        BigInt(s) >= 1n &&
        BigInt(s) <= 9223372036854775807n,
      "Trang lịch sử không hợp lệ.",
    )
    .optional(),
});
export const rewardsSchema = z.object({ member: z.string().trim().optional() });
export const redeemSchema = z.object({
  member: z
    .string({ error: "Mã hội viên phải là chuỗi ký tự." })
    .trim()
    .regex(
      /^[a-zA-Z0-9_-]{1,32}$/,
      "Mã hội viên chỉ gồm 1–32 chữ cái không dấu, chữ số, dấu gạch ngang hoặc gạch dưới.",
    ),
  key: z
    .string({ error: "Mã yêu cầu đổi điểm không hợp lệ." })
    .regex(/^[a-zA-Z0-9_-]{8,100}$/, "Mã yêu cầu đổi điểm không hợp lệ."),
});
export type CreateProductDto = z.infer<typeof productSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
export type VoucherDto = z.infer<typeof voucherSchema>;
export type ReceiptDto = z.infer<typeof receiptSchema>;
export type ReceiptListDto = z.infer<typeof receiptListSchema>;
export type RewardsDto = z.infer<typeof rewardsSchema>;
export type RedeemDto = z.infer<typeof redeemSchema>;
