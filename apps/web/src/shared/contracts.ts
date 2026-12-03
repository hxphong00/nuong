export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  available: boolean | number;
  included?: boolean;
}
export interface Voucher {
  code: string;
  discount: number;
  minimum: number;
  max_uses: number;
  active: number | boolean;
  used: number;
}
interface Table {
  id: string;
  session_id: string | null;
  token: string | null;
  pin: string | null;
}
export interface Item {
  name: string;
  qty: number;
  price: number;
}
export type OrderStatus = "received" | "cooking" | "ready" | "served";
type PrintState =
  | "pending"
  | "sending"
  | "spooled"
  | "uncertain"
  | "confirmed";
export interface Ticket {
  id: string;
  table_id: string;
  session_id?: string;
  created_at: string;
  note: string;
  status: OrderStatus;
  print_state?: PrintState;
  items: Item[];
}
export interface Report {
  total: number;
  refund_total: number;
  net_total: number;
  receipt_count: number;
  discount: number;
  points_earned: number;
  top_items: { name: string; qty: number; amount: number }[];
}
export interface Menu {
  menu: Product[];
  tickets: Ticket[];
  table: string;
}
export interface Dashboard {
  guest_url?: string | null;
  menu: Product[];
  tickets: Ticket[];
  tables: Table[];
  report: Report | null;
}
export interface Totals {
  subtotal: number;
  discount: number;
  total: number;
}
export interface CashReceipt extends Totals {
  id: string;
  paid_at: string;
  table_id: string;
  member: string | null;
  voucher: string | null;
  points_earned: number;
}
export interface GuestReceipt extends Totals {
  id: string;
  paid_at: string;
  table_id: string;
  items: Item[];
  reviewed: boolean;
}
export interface Catalog {
  products: Product[];
  vouchers: Voucher[];
}
export interface ReceiptPage {
  receipts: CashReceipt[];
  next: string | number | null;
}
export interface Rewards {
  cost: number;
  discount: number;
  member: {
    code: string;
    points: number;
    history: {
      voucher: string;
      discount: number;
      minimum: number;
      points_spent: number;
      issued_at: string;
      receipt_id: string | null;
    }[];
  } | null;
}
export interface ServiceRequest {
  id: string;
  kind: "help" | "bill";
  status?: string;
  created_at: string;
  table_id?: string;
}
export interface StaffQueue {
  requests: ServiceRequest[];
  reservations: {
    id: string;
    name: string;
    guests: number;
    phone: string;
    arrival: string;
    status: string;
  }[];
  reviews: {
    table_id: string;
    stars: number;
    comment: string;
    created_at: string;
  }[];
}

export interface RecentOrderConfirmation {
  code: "RECENT_ORDER_CONFIRMATION";
  recentItems: { productId: string; name: string; qty: number; secondsAgo: number; orderId: string }[];
  recentOrderIds: string[];
}
