export interface Reservation {
  id: string;
  name: string;
  phone: string;
  guests: number;
  arrival: string;
  status: "pending" | "confirmed" | "completed" | "cancelled";
}
export interface GuestReceipt {
  id: string;
  table_id: string;
  subtotal: number;
  discount: number;
  total: number;
  paid_at: string;
}
export interface ReceiptItem {
  name: string;
  price: number;
  qty: number;
}
export interface GuestRequest {
  id: string;
  kind: "help" | "bill";
  status: string;
  created_at: string;
}
export interface QueueRequest {
  id: string;
  kind: string;
  table_id: string;
  created_at: string;
}
export interface StaffReview {
  table_id: string;
  stars: number;
  comment: string;
  created_at: string;
}
