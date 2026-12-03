import { z } from "zod";
const memberCode = z.string().max(32).optional().nullable();
export const memberQuerySchema = z.object({
  member: z.string().min(1).max(32),
});
export const quoteSchema = z.object({
  session: z.string().min(1).max(100),
  member: memberCode,
  voucher: memberCode,
});
export const checkoutSchema = quoteSchema.extend({
  expected: z.number().int().nonnegative(),
});
export type QuoteDto = z.infer<typeof quoteSchema>;
export type CheckoutDto = z.infer<typeof checkoutSchema>;
