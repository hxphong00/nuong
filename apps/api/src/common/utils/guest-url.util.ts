/** Public origin advertised in printed table QR codes, independent of the staff browser. */
export function guestUrl(value = process.env.NUONG_PUBLIC_URL): string | null {
  if (!value?.trim()) return null;
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash)
    throw new Error("NUONG_PUBLIC_URL phải là địa chỉ http(s) của quán, không có đường dẫn hoặc mật khẩu.");
  return url.origin;
}
