export interface Shift {
  id: string;
  opened_by: string;
  opened_at: string;
  opening_cash: number;
  status: "open" | "closed";
  closed_by: string | null;
  closed_at: string | null;
  actual_cash: number | null;
  expected_cash: number | null;
  variance: number | null;
  variance_note: string;
}

export interface CashMovement {
  id: string;
  shift_id: string;
  kind: "in" | "out";
  amount: number;
  reason: string;
  created_by: string;
  created_at: string;
}

export interface Refund {
  id: string;
  receipt_id: string;
  shift_id: string | null;
  amount: number;
  reason: string;
  requested_by: string;
  approved_by: string;
  request_id: string;
  created_at: string;
}
