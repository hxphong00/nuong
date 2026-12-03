import type { Product } from "../../shared/contracts";
import { esc } from "../../shared/dom";
import { money } from "../../shared/format";
import { actionButton as btn, resolveCategoryFilter } from "../../shared/ui";
import type { OrderDraft } from "./cart-model";
import { menuImages } from "./menu-images";

function menuImage(id: string) {
  const image = menuImages[id];
  if (!image) return "";
  return `<figure class="menu-image"><img src="${esc(image.src)}" alt="${esc(image.alt)}" loading="lazy" width="640" height="420"><figcaption>Ảnh minh họa đã chỉnh kích thước · ${esc(image.author)} · <a href="${esc(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">Nguồn ảnh</a> · <a href="${esc(image.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(image.license)}</a></figcaption></figure>`;
}

export function renderMenu(
  menu: Product[],
  draft: OrderDraft,
  category: string,
  guest: boolean,
  cartTotal: number,
) {
  const { categories, activeCategory } = resolveCategoryFilter(menu, category);
  const count = Object.values(draft.items).reduce((a, b) => a + b, 0);
  const visible = menu.filter(
    (p) => activeCategory === "Tất cả" || p.category.trim() === activeCategory,
  );
  const cards = visible
    .map((p) => {
      const qty = draft.items[p.id] || 0;
      const stateClass = `${qty ? " card--selected" : ""}${!p.available ? " card--soldout" : ""}`;
      const controls = guest
        ? `${qty ? `${btn("−", "minus", p.id, "secondary qty-btn")}<span class="qty-val">${qty}</span>` : ""}${p.available ? btn("+ Thêm", "plus", p.id, qty ? "hot" : "secondary") : '<span class="soldout-pill">Hết món</span>'}`
        : btn(p.available ? "Đánh dấu hết" : "Mở bán lại", "available", p.id);
      const selectedBadge =
        guest && qty ? `<span class="qty-pill">Đã chọn ${qty}</span>` : "";
      return `<article class="card${stateClass}">${menuImage(p.id)}<div class="card-meta"><span class="cat-tag">${esc(p.category)}</span>${selectedBadge}</div><h3>${esc(p.name)}</h3><p class="muted">${esc(p.description)}</p><div class="actionline"><span class="price${p.included ? " price--included" : ""}">${p.included ? "Trong gói" : money(p.price)}</span><div class="card-controls">${controls}</div></div></article>`;
    })
    .join("");
  const filters = categories
    .map((c) => btn(c, "category", c, c === activeCategory ? "tab active" : "tab"))
    .join("");
  const summary = `<p class="menu-summary">Đang xem <b>${esc(activeCategory)}</b> · ${visible.length} món${guest && count ? ` · Đã chọn ${count} phần` : ""}</p>`;
  const cartBar =
    guest && count
      ? btn(`Xem giỏ · ${count} phần · ${money(cartTotal)}`, "cart", "", "cartbar")
      : "";
  return `<div class="filters filters--sticky">${filters}</div>${summary}<div class="grid">${cards || '<p class="panel">Chưa có món nào trong thực đơn.</p>'}</div>${cartBar}`;
}
