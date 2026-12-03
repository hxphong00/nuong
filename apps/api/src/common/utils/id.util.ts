import { randomBytes } from "node:crypto";
export const newId = () => randomBytes(12).toString("hex");
export const newGuestToken = () => randomBytes(24).toString("base64url");
