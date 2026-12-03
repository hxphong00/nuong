import { z } from "zod";
import { ADVANCEABLE_ORDER_STAGES } from "../../stations/types/stations.types";
export const orderSchema = z.object({
  items: z
    .record(z.string(), z.number().int().min(1).max(30))
    .refine(
      (items) =>
        Object.keys(items).length > 0 && Object.keys(items).length <= 100,
    ),
  prices: z.record(z.string(), z.number().int().min(0)),
  key: z.string().min(8).max(100),
  note: z.string().max(250),
  confirmRecentOrderIds: z.array(z.string().min(1).max(100)).max(1000).optional(),
});
export const openTableSchema = z.object({
  table: z.string().min(1).max(20),
  guests: z.number().int().min(0).max(30).default(0),
});
export const enterTableSchema = z.object({
  table: z.string().trim().min(1).max(20),
}).strict();
export const joinTableSchema = z.object({
  table: z.string().min(1).max(20),
  code: z.string().max(100),
});
export const advanceOrderSchema = z.object({
  id: z.string().min(1).max(100),
  status: z.enum(ADVANCEABLE_ORDER_STAGES),
});
export const availabilitySchema = z.object({
  id: z.string().min(1).max(100),
  available: z.boolean(),
});
export const sessionSchema = z.object({ session: z.string().min(1).max(100) });
export const printConfirmSchema = z.object({ id: z.string().min(1).max(100) });
export type OrderDto = z.infer<typeof orderSchema>;
export type OpenTableDto = z.infer<typeof openTableSchema>;
export type JoinTableDto = z.infer<typeof joinTableSchema>;

export type EnterTableDto = z.infer<typeof enterTableSchema>;
