import { z } from "zod";

/** Technical route identifiers shared by station and shift endpoints. Domain codes keep their own schemas. */
export const identifierSchema = z.string().trim().min(1).max(200);
