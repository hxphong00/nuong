import { z } from "zod";
import { identifierSchema } from "../../../common/validation/identifier.schema";

const text = z.string().trim().min(1).max(500);
const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const openShiftSchema = z.object({
  openedBy: text.optional(),
  openingCash: money,
}).strict();
export const cashMovementSchema = z.object({
  kind: z.enum(["in", "out"]),
  amount: money.min(1),
  reason: text,
  createdBy: text.optional(),
}).strict();
export const closeShiftSchema = z.object({
  closedBy: text.optional(),
  actualCash: money,
  varianceNote: z.string().trim().max(2000).default(""),
}).strict();
export const refundSchema = z.object({
  receiptId: text,
  amount: money.min(1),
  reason: text,
  requestedBy: text,
  approvedBy: text.optional(),
  requestId: z.string().trim().min(8).max(200),
}).strict();
export const shiftIdSchema = identifierSchema;
