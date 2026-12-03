export const ORDER_STAGES = ["received", "cooking", "ready", "served"] as const;
export const ADVANCEABLE_ORDER_STAGES = ["cooking", "ready", "served"] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];
export const PREVIOUS_ORDER_STAGE: ReadonlyMap<string, OrderStage> = new Map([
  ["cooking", "received"],
  ["ready", "cooking"],
  ["served", "ready"],
]);

export type Item = { product_id: string; name: string; qty: number };
export type TicketRow = {
  id: string;
  order_id: string;
  station_id: string;
  station_name: string;
  table_id: string;
  note: string | null;
  status: string;
  created_at: string;
};
export type Ticket = TicketRow & { items: Item[] };
