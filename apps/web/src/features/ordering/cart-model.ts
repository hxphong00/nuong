import type { Product } from "../../shared/contracts";
import { requestId } from "../../shared/request-id";
export interface OrderDraft {
  items: Record<string, number>; note: string; key: string;
  prices?: Record<string, number>; confirmRecentOrderIds?: string[];
}
type DraftStorage = Pick<Storage, "getItem" | "setItem">;
export class CartModel {
  draft: OrderDraft;
  constructor(private readonly storage: DraftStorage, private readonly slot: string) {
    this.draft = JSON.parse(storage.getItem(slot) || '{"items":{},"note":"","key":""}');
  }
  save() { this.storage.setItem(this.slot, JSON.stringify(this.draft)); }
  resetRequest() {
    this.draft.key = "";
    delete this.draft.prices;
    delete this.draft.confirmRecentOrderIds;
  }
  total(menu: Product[]) {
    return Object.entries(this.draft.items).reduce((sum, [id, qty]) =>
      sum + (menu.find(product => product.id === id)?.price || 0) * qty, 0);
  }
  prepare(menu: Product[]) {
    this.draft.key ||= requestId();
    this.draft.prices ??= Object.fromEntries(menu.map(product => [product.id, product.price]));
    this.save();
    return this.draft;
  }
  clear() { this.draft = { items: {}, note: "", key: "" }; this.save(); }
}
