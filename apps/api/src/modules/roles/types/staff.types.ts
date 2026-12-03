export const ROLES = ["waiter", "kitchen", "cashier", "manager"] as const;
export type Role = (typeof ROLES)[number];

const waiter = [
  "table:open",
  "table:close_empty",
  "order:serve",
  "engage:manage",
  "menu:read",
];
const kitchen = [
  "kitchen:view",
  "kitchen:advance",
  "kitchen:print_confirm",
  "menu:availability",
  "menu:read",
];
const cashier = [
  "cashier:quote",
  "cashier:checkout",
  "cashier:balance",
  "shift:manage",
  "menu:read",
];
export const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<string>>> = {
  waiter: new Set(waiter),
  kitchen: new Set(kitchen),
  cashier: new Set(cashier),
  manager: new Set([
    ...waiter,
    ...kitchen,
    ...cashier,
    "admin:manage",
    "staff:manage",
    "refund:approve",
    "shift:approve",
    "report:view",
  ]),
};

export interface Staff {
  id: string;
  username: string;
  display_name: string;
  role: Role;
}
export interface Account extends Staff {
  active: number;
  created_at: string;
}
