type KeyStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const requestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

export function persistedRequestKey(
  slot: string,
  storage: KeyStorage = sessionStorage,
): string {
  const existing = storage.getItem(slot);
  if (existing) return existing;
  const generated = requestId();
  storage.setItem(slot, generated);
  return generated;
}

export function clearRequestKey(
  slot: string,
  storage: KeyStorage = sessionStorage,
): void {
  storage.removeItem(slot);
}
