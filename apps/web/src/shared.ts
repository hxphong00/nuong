export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error("Thiếu thành phần giao diện " + id);
  return node as T;
}
export const fixedTable = new URLSearchParams(location.hash.slice(1)).get(
  "table",
);
export const staff = location.pathname === "/staff";
export const token =
  new URLSearchParams(location.hash.slice(1)).get("ban") || "";
export const auth = { key: sessionStorage.getItem("staffKey") || "" };
const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export const esc = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => entities[c]);
export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value) + " đ";
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Không thể thực hiện thao tác.";
export function notice(value: string) {
  element("notice").textContent = value;
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { "X-Table-Token": token };
  if (staff && auth.key) headers.Authorization = "Bearer " + auth.key;
  const options: RequestInit = { headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) {
    const detail = result?.message ?? result?.error;
    throw new Error(typeof detail === "string" ? detail : "Không thể kết nối");
  }
  return result as T;
}
