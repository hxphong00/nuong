import { z } from "zod";

const requiredText = z.string("Vui lòng nhập đủ thông tin đặt bàn.");
const arrival = requiredText
  .refine((value) => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(value + ":00+07:00");
    return (
      Number.isFinite(timestamp) &&
      new Date(timestamp + 7 * 3600000).toISOString().slice(0, 16) === value
    );
  }, "Ngày giờ đến không hợp lệ.")
  .transform((value) => value + ":00+07:00");

export const reservationSchema = z.object({
  name: requiredText
    .trim()
    .refine(
      (value) => Array.from(value).length > 0 && Array.from(value).length <= 80,
      "Kiểm tra lại tên khách.",
    ),
  phone: requiredText
    .transform((value) => value.replace(/[\s.-]/g, ""))
    .pipe(
      z
        .string()
        .regex(/^(?:0|\+84)\d{9}$/, "Kiểm tra lại số điện thoại Việt Nam."),
    ),
  arrival,
  key: requiredText.regex(/^[a-zA-Z0-9_-]{16,80}$/, "Mã yêu cầu không hợp lệ."),
  guests: z.number("Số khách phải từ 1 đến 99.").int().min(1).max(99),
});
export const mealReviewSchema = z.object({
  stars: z.number("Chọn đánh giá từ 1 đến 5 sao.").int().min(1).max(5),
  comment: z
    .string()
    .refine(
      (value) => Array.from(value).length <= 500,
      "Góp ý tối đa 500 ký tự.",
    )
    .transform((value) => value.trim())
    .default(""),
});
export const serviceRequestSchema = z.object({
  kind: z.enum(["help", "bill"], "Loại yêu cầu không hợp lệ."),
});
export const requestIdSchema = z.object({ id: z.string().min(1) });
export const bookingStateSchema = requestIdSchema.extend({
  status: z.enum(
    ["confirmed", "completed", "cancelled"],
    "Trạng thái đặt bàn không hợp lệ.",
  ),
});
export type ReservationDto = z.infer<typeof reservationSchema>;
export type MealReviewDto = z.infer<typeof mealReviewSchema>;
export type ServiceRequestDto = z.infer<typeof serviceRequestSchema>;
export type BookingStateDto = z.infer<typeof bookingStateSchema>;
export type RequestIdDto = z.infer<typeof requestIdSchema>;
