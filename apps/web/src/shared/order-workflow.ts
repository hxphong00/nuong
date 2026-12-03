import type { OrderStatus } from "./contracts";

export const NEXT_ORDER_STATUS: Partial<
  Record<OrderStatus, Exclude<OrderStatus, "received">>
> = {
  received: "cooking",
  cooking: "ready",
  ready: "served",
};

export const ADVANCE_ORDER_LABEL: Partial<Record<OrderStatus, string>> = {
  received: "Bắt đầu làm",
  cooking: "Báo món sẵn sàng",
  ready: "Đã phục vụ",
};

export function canAdvanceOrder(
  status: OrderStatus,
  hasPermission: (permission: string) => boolean,
): boolean {
  if (status === "served") return false;
  return hasPermission(status === "ready" ? "order:serve" : "kitchen:advance");
}
