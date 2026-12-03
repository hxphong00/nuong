import { timingSafeEqual } from "node:crypto";

/** Compare UTF-8 secrets without leaking a matching prefix or throwing on unequal byte lengths. */
export function secretsEqual(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}
