export interface Session {
  id: string;
  table_id: string;
  status: string;
  token: string;
}
export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  available: number;
  included?: boolean;
}
export interface OrderItem {
  name: string;
  price: number;
  qty: number;
}
export interface Ticket {
  id: string;
  session_id: string;
  status: string;
  note: string;
  created_at: string;
  table_id: string;
  print_state?: string | null;
  detail?: string;
  items: OrderItem[];
}
export interface Table {
  id: string;
  session_id: string | null;
  token: string | null;
  pin?: string | null;
}
