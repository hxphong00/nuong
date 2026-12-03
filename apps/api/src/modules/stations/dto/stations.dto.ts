import { z } from "zod";
import { identifierSchema as id } from "../../../common/validation/identifier.schema";
import { ADVANCEABLE_ORDER_STAGES } from "../types/stations.types";
export const stationIdSchema = id;
export const stationAssignmentSchema = z.object({ productId: id, stationId: id }).strict();
export const stationRouteSchema = z.object({ orderId: id }).strict();
export const stationAdvanceSchema = z.object({ ticketId: id, status: z.enum(ADVANCEABLE_ORDER_STAGES) }).strict();
export const stationTicketsQuerySchema = z.object({ stationId: id.optional(), sessionId: id.optional() }).strict();

export type StationAssignmentDto = z.infer<typeof stationAssignmentSchema>;
