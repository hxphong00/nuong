import { api, ApiError } from "../../shared/api";
import type { RecentOrderConfirmation } from "../../shared/contracts";
import { element as $, esc, notice, setHtmlIfChanged } from "../../shared/dom";
import { money } from "../../shared/format";
import {
  actionButton as btn,
  modal,
  type ActionHandler,
  type FeatureContext,
  type FeatureScreen,
} from "../../shared/ui";
import { CartModel } from "./cart-model";
import { renderMenu } from "./menu";

export function createOrdering(
  context: Pick<FeatureContext, "render" | "refresh" | "setPage"> & {
    tableToken: string;
    getMenu: () => ReturnType<FeatureContext["getDashboard"]>["menu"];
  },
): FeatureScreen {
  const cart = new CartModel(sessionStorage, "cart-" + context.tableToken);
  let category = "Tất cả";
  let pendingRecentOrderIds: string[] = [];
  function resetRequest() {
    cart.resetRequest();
    pendingRecentOrderIds = [];
  }
  function adjustItem(id: string, delta: number) {
    cart.draft.items[id] = Math.min(30, Math.max(0, (cart.draft.items[id] || 0) + delta));
    if (!cart.draft.items[id]) delete cart.draft.items[id];
    resetRequest();
    cart.save();
    context.render();
  }
  function openCartModal() {
    const entries = Object.entries(cart.draft.items);
    if (!entries.length) {
      const dialog = document.getElementById("modal") as HTMLDialogElement | null;
      if (dialog?.open) dialog.close();
      notice("Giỏ món đang trống.");
      return;
    }
    const itemsHtml = entries
      .map(([id, n]) => {
        const product = context.getMenu().find((p) => p.id === id);
        const name = product?.name || id;
        const unit = product?.included ? "Trong gói" : money(product?.price ?? 0);
        const rowTotal = product?.included ? "Trong gói" : money((product?.price ?? 0) * n);
        return `<div class="line cart-line"><div><strong>${esc(name)} × ${n}</strong><br><small>${esc(unit)} · ${esc(rowTotal)}</small></div><div class="cart-line-controls">${btn("−", "cartminus", id, "secondary qty-btn", "Giảm số lượng " + name)}<span class="qty-val">${n}</span>${btn("+", "cartplus", id, "secondary qty-btn", "Tăng số lượng " + name)}</div></div>`;
      })
      .join("");
    modal(
      `<h2>Giỏ món</h2>${itemsHtml}<label for="note">Ghi chú cho bếp</label><textarea id="note" maxlength="250">${esc(cart.draft.note)}</textarea><p class="cart-total-row"><span>Tạm tính</span><b>${money(cart.total(context.getMenu()))}</b></p>${btn("Gửi bếp", "submit", "", "hot")}`,
    );
  }
  const handleAction: ActionHandler = async (a, v) => {
    if (a === "category") {
      category = v;
      context.render();
      return true;
    }
    if (a === "plus" || a === "minus") {
      adjustItem(v, a === "plus" ? 1 : -1);
      return true;
    }
    if (a === "cartplus" || a === "cartminus") {
      const noteEl = document.getElementById("note") as HTMLTextAreaElement | null;
      if (noteEl && cart.draft.note !== noteEl.value) cart.draft.note = noteEl.value;
      adjustItem(v, a === "cartplus" ? 1 : -1);
      openCartModal();
      return true;
    }
    if (a === "backtocart") {
      delete cart.draft.confirmRecentOrderIds;
      pendingRecentOrderIds = [];
      cart.save();
      openCartModal();
      return true;
    }
    if (a === "cart") {
      openCartModal();
      return true;
    }
    if (a === "submit" || a === "confirmorder") {
      if (a === "submit" && cart.draft.note !== $<HTMLTextAreaElement>("note").value) {
        resetRequest();
        cart.draft.note = $<HTMLTextAreaElement>("note").value;
      }
      if (a === "confirmorder")
        cart.draft.confirmRecentOrderIds = [...pendingRecentOrderIds];
      cart.prepare(context.getMenu());
      try {
        await api("/api/order", cart.draft);
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.status === 409 &&
          err.code === "RECENT_ORDER_CONFIRMATION"
        ) {
          const warning = err.details as unknown as RecentOrderConfirmation;
          if (!Array.isArray(warning.recentItems) || !Array.isArray(warning.recentOrderIds))
            throw err;
          pendingRecentOrderIds = [...warning.recentOrderIds];
          modal(
            `<h2>Món này vừa được gọi</h2><p>Bàn đã gọi các món dưới đây trong vòng một phút. Bạn có muốn gọi thêm?</p>${warning.recentItems.map((item) => `<p class="line">${esc(item.name)} × ${item.qty} · cách đây ${item.secondsAgo} giây</p>`).join("")}<div class="actions">${btn("Quay lại giỏ", "backtocart")}${btn("Vẫn gọi thêm", "confirmorder", "", "hot")}</div>`,
          );
          return true;
        }
        if (err instanceof ApiError && err.status === 400) {
          resetRequest();
          cart.save();
        }
        throw err;
      }
      pendingRecentOrderIds = [];
      cart.clear();
      $<HTMLDialogElement>("modal").close();
      context.setPage("history");
      notice("Bếp đã nhận lượt gọi món.");
      await context.refresh();
      return true;
    }
    if (a === "available") {
      const product = context.getMenu().find((product) => product.id === v);
      if (!product) throw new Error("Không tìm thấy món.");
      await api("/api/staff/availability", { id: v, available: !product.available });
      await context.refresh();
      return true;
    }
    return false;
  };
  return {
    handleAction,
    render(mode) {
      const guest = mode === "menu";
      setHtmlIfChanged(
        $("view"),
        renderMenu(
          context.getMenu(),
          cart.draft,
          category,
          guest,
          cart.total(context.getMenu()),
        ),
      );
    },
  };
}
