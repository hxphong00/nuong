import { randomBytes, randomUUID } from "node:crypto";

export const randomHex = (bytes: number) => randomBytes(bytes).toString("hex");
export const randomToken = (bytes: number) => randomBytes(bytes).toString("base64url");
export const newId = () => randomHex(12);
export const newCompactUuid = () => randomUUID().replaceAll("-", "");
