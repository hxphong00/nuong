export interface Receipt {
  id: string;
  session_id: string;
  subtotal: number;
  discount: number;
  total: number;
  member: string | null;
  voucher: string | null;
  points_earned: number;
  paid_at: string;
  method: "cash";
}

export interface ItemSummary {
  product_id: string;
  name: string;
  price: number;
  qty: number;
}

export interface Campaign {
  minimum: number;
  discount: number;
  max_uses: number;
}

export interface Redemption {
  request_key: string;
  member: string;
  voucher: string;
  points_spent: number;
  issued_at: string;
}

export type NewReceipt = Omit<Receipt, "paid_at" | "method">;
