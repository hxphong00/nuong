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
