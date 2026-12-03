/** Preserve the API's case-insensitive Bearer scheme and surrounding whitespace handling. */
export function bearerToken(header: unknown): string | undefined {
  return typeof header === "string" ? /^bearer\s+(.+)$/i.exec(header.trim())?.[1] : undefined;
}
