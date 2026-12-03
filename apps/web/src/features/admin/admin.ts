import { api } from "../../shared/api";
import type {
  CashReceipt,
  Catalog,
  Item,
  ReceiptPage,
  Rewards,
  Voucher,
  Product,
} from "../../shared/contracts";
import { esc, mountView, notice } from "../../shared/dom";
import { dateTime, message, money } from "../../shared/format";
import {
  bindFormSubmit,
  booleanSelect,
  moneyInput,
  textInput,
  textareaInput,
} from "../../shared/forms";
import { clearRequestKey, persistedRequestKey } from "../../shared/request-id";
import {
  bindActionClick,
  dataButton,
  receiptLines,
  resolveCategoryFilter,
  type FeatureScreen,
} from "../../shared/ui";

export function createAdmin(): FeatureScreen {
  const base = "/api/staff/admin/";
  const tabs = {
    products: "Danh mục món",
    vouchers: "Chiến dịch voucher",
    rewards: "Đổi điểm",
    receipts: "Lịch sử phiếu thu",
  };
  let tab = "products",
    productCategory = "Tất cả",
    term = "",
    before: string | null = null,
    cursors: (string | null)[] = [];
  let catalog: Catalog,
    root: HTMLElement,
    rewardMember = "";
  const defaultCategories = ["Thịt nướng", "Món kèm", "Đồ uống", "Nước lẩu", "Tráng miệng"];
  const button = (caption: string, action: string, id: string | number = "", active = false) =>
    dataButton(caption, { admin: action, id }, active ? "tab active" : "secondary");

  function categorySuggestions() {
    const existing = resolveCategoryFilter(catalog?.products || [], "Tất cả").categories.filter(
      (c) => c !== "Tất cả",
    );
    return [...new Set([...existing, ...defaultCategories])];
  }

  function showEditor(
    kind: "product" | "voucher",
    record?: Product | Voucher | null,
  ) {
    const item: Partial<Product & Voucher> = record || {};
    const isProduct = kind === "product";
    const suggestions = categorySuggestions();
    const categoryDatalist = `<datalist id="admin-categories">${suggestions.map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist>`;
    const categoryPicks = `<div class="admin-cat-picks"><small>Chọn nhanh nhóm món:</small>${suggestions.map((c) => `<button type="button" class="tab${item.category === c ? " active" : ""}" data-pick-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>`;
    const fields = isProduct
      ? textInput("Tên món", "name", item.name || "", 'required maxlength="100"') +
        textInput("Nhóm món", "category", item.category || "", 'list="admin-categories" required maxlength="60"') +
        categoryDatalist +
        categoryPicks +
        textareaInput("Mô tả", "description", item.description || "", 'maxlength="500"') +
        moneyInput("Giá một phần (đồng)", "price", item.price ?? "") +
        booleanSelect("Đang bán", "available", item.available ?? true)
      : textInput(
          "Mã voucher",
          "code",
          item.code || "",
          record ? "readonly" : 'required maxlength="32" pattern="[A-Za-z0-9_\\-]+"',
        ) +
        moneyInput("Số tiền giảm (đồng)", "discount", item.discount ?? "", 1) +
        moneyInput("Giá trị đơn tối thiểu (đồng)", "minimum", item.minimum ?? 0) +
        moneyInput("Tổng số lượt được dùng", "max_uses", item.max_uses ?? "", Math.max(1, item.used || 0)) +
        booleanSelect("Cho phép sử dụng", "active", item.active ?? true);
    root.querySelector<HTMLElement>(".admin-content")!.innerHTML =
      `<form class="panel" data-form="${kind}" data-existing="${record ? "1" : ""}" data-id="${esc(item.id || "")}">
        <h2>${record ? "Chỉnh sửa" : "Thêm"} ${isProduct ? "món" : "voucher"}</h2>${fields}
        <p class="actions"><button class="hot">Lưu thay đổi</button>${button("Quay lại", "back")}</p></form>`;
  }

  function listCatalog() {
    const isProduct = tab === "products";
    let categoryFilterHtml = "";
    let cards: string[];
    if (isProduct) {
      const { categories, activeCategory } = resolveCategoryFilter(
        catalog.products,
        productCategory,
      );
      productCategory = activeCategory;
      categoryFilterHtml = `<div class="filters admin-cat-filter">${categories.map((c) => button(c, "category", c, c === activeCategory)).join("")}</div>`;
      cards = catalog.products
        .filter((p) => activeCategory === "Tất cả" || p.category.trim() === activeCategory)
        .map(
          (p) =>
            `<article class="card${p.available ? "" : " card--soldout"}"><div class="card-meta"><span class="cat-tag">${esc(p.category)}</span><span class="pill ${p.available ? "" : "warn"}">${p.available ? "Đang bán" : "Hết món"}</span></div><h3>${esc(p.name)}</h3><p class="muted">${esc(p.description)}</p>
       <div class="actionline"><span class="price">${money(p.price)}</span>${button("Chỉnh sửa", "edit", p.id)}</div></article>`,
        );
    } else {
      cards = catalog.vouchers.map(
        (v) =>
          `<article class="card"><div class="card-meta"><span class="pill ${v.active ? "" : "warn"}">${v.active ? "Đang mở" : "Đã tắt"}</span></div><h3>${esc(v.code)}</h3><p>Giảm ${money(v.discount)} từ ${money(v.minimum)}</p>
       <div class="actionline"><span>${v.used}/${v.max_uses} lượt</span>${button("Chỉnh sửa", "edit", v.code)}</div></article>`,
      );
    }
    return `<div class="actions">${button(isProduct ? "Thêm món" : "Tạo voucher", "new")}</div>${categoryFilterHtml}
      <div class="grid">${cards.join("") || "Danh sách trống."}</div>`;
  }

  function listReceipts(result: ReceiptPage) {
    const cards = result.receipts.map(
      (r) => `<article class="panel"><div class="actionline"><h3>Bàn ${esc(r.table_id)}</h3>
      <b>${money(r.total)}</b></div><p>${esc(dateTime(r.paid_at))} · ${esc(r.member || "Khách vãng lai")}</p>
      <p>Mã phiếu ${esc(r.id)}</p>${button("Chi tiết phiếu", "detail", r.id)}</article>`,
    );
    return `<form class="panel" data-form="search">${textInput("Tra theo mã phiếu, mã bàn hoặc mã hội viên", "q", term, 'maxlength="64"')}
      <p></p><button>Tìm phiếu</button></form>${cards.join("") || "<p>Chưa có phiếu thu phù hợp.</p>"}
      <div class="actions">${cursors.length ? button("Trang trước", "previous") : ""}
      ${result.next ? button("Trang sau", "next", result.next) : ""}</div>`;
  }

  function rewardPanel(result: Rewards) {
    const m = result.member;
    const lookup = `<form class="panel" data-form="member">${textInput("Mã hội viên", "member", rewardMember, 'maxlength="32" required')}
      <p></p><button>Tra cứu điểm và voucher</button></form>`;
    if (!m) return lookup;
    const history = m.history.map(
      (r) => `<article class="card"><h3>${esc(r.voucher)}</h3>
      <p>Giảm ${money(r.discount)} từ ${money(r.minimum)}</p><p>Đã đổi ${r.points_spent} điểm · ${esc(dateTime(r.issued_at))}</p>
      <p>${r.receipt_id ? "Đã dùng trên phiếu " + esc(r.receipt_id) : "Còn lượt dùng"}</p></article>`,
    );
    return (
      lookup +
      `<article class="panel"><h2>${esc(m.code)} · ${m.points} điểm</h2>
      <p>${result.cost} điểm đổi một voucher cá nhân trị giá ${money(result.discount)}, áp dụng cho đơn từ ${money(result.discount)}.</p>
      ${m.points >= result.cost ? button("Đổi " + result.cost + " điểm lấy voucher", "redeem", m.code) : "Chưa đủ điểm để đổi."}</article>
      <h2>Voucher đã đổi</h2><div class="grid">${history.join("") || "Chưa có lượt đổi."}</div>`
    );
  }

  async function render() {
    const mount = mountView("");
    root = mount;
    mount.innerHTML = `<div class="filters">${Object.entries(tabs)
      .map(([id, label]) => button(label, "tab", id, tab === id))
      .join("")}</div>
      <div class="admin-content" aria-live="polite">Đang tải…</div>`;
    const history = tab === "receipts";
    const query = new URLSearchParams({ q: term });
    if (before !== null) query.set("before", before);
    const rewards = tab === "rewards";
    let html: string;
    if (rewards) {
      try {
        html = rewardPanel(
          await api<Rewards>(base + "rewards?member=" + encodeURIComponent(rewardMember)),
        );
      } catch (err) {
        if (!mount.isConnected) return;
        notice(message(err));
        html = rewardPanel({ member: null, cost: 0, discount: 0 });
      }
    } else if (history) {
      html = listReceipts(await api<ReceiptPage>(base + "receipts?" + query));
    } else {
      const fresh = await api<Catalog>(base + "catalog");
      if (!mount.isConnected) return;
      catalog = fresh;
      html = listCatalog();
    }
    if (!mount.isConnected) return;
    mount.querySelector<HTMLElement>(".admin-content")!.innerHTML = html;

    bindActionClick(mount, "[data-admin]", async (b) => {
      const action = b.dataset.admin,
        id = b.dataset.id || "";
      if (action === "tab") tab = id;
      if (action === "category") productCategory = id;
      if (action === "redeem") {
        const retrySlot = "reward-request-" + id;
        const issued = await api<{ voucher: string }>(base + "rewards/redeem", {
          member: id,
          key: persistedRequestKey(retrySlot),
        });
        clearRequestKey(retrySlot);
        notice("Đã đổi điểm. Voucher của " + id + " là " + issued.voucher);
        if (!mount.isConnected) return;
      }
      if (action === "previous") before = cursors.pop() ?? null;
      if (action === "next") {
        cursors.push(before);
        before = id;
      }
      if (action === "new" || action === "edit") {
        const record =
          action === "edit"
            ? tab === "products"
              ? catalog.products.find((p) => p.id === id)
              : catalog.vouchers.find((v) => v.code === id)
            : null;
        showEditor(tab === "products" ? "product" : "voucher", record);
        return;
      }
      if (action === "detail") {
        const { receipt: r, items } = await api<{ receipt: CashReceipt; items: Item[] }>(
          base + "receipt?id=" + encodeURIComponent(id),
        );
        if (!mount.isConnected) return;
        mount.querySelector<HTMLElement>(".admin-content")!.innerHTML =
          `<article class="panel"><h2>Phiếu thu · Bàn ${esc(r.table_id)}</h2>
          <p>Mã phiếu ${esc(r.id)}</p><p>${esc(dateTime(r.paid_at))} · Tiền mặt</p>
          ${receiptLines(items)}
          <p>Tiền món ${money(r.subtotal)}</p><p>Giảm giá ${money(r.discount)} ${esc(r.voucher || "")}</p>
          <h3>Thực thu ${money(r.total)}</h3><p>${esc(r.member || "Khách vãng lai")} · ${r.points_earned} điểm</p>
          ${button("Trở về danh sách", "back")}</article>`;
        return;
      }
      await render();
    });

    bindFormSubmit(mount, async (form, fields) => {
      const body: Record<string, string | number | boolean> = fields;
      if (form.dataset.form === "member") {
        rewardMember = String(body.member).trim().toUpperCase();
        notice("");
      } else if (form.dataset.form === "search") {
        term = String(body.q).trim();
        before = null;
        cursors = [];
      } else {
        const kind = form.dataset.form,
          editing = form.dataset.existing === "1";
        for (const field of ["price", "discount", "minimum", "max_uses"]) {
          if (field in body) body[field] = Number(body[field]);
        }
        if (kind === "product") {
          if (editing) body.id = form.dataset.id || "";
          else productCategory = String(body.category || "").trim() || "Tất cả";
          body.available = body.available === "1";
        } else body.active = body.active === "1";
        await api(base + kind + "/" + (editing ? "update" : "create"), body);
        notice("Đã lưu thay đổi.");
      }
      if (mount.isConnected) await render();
    });

    mount.addEventListener("click", (event) => {
      const pick =
        event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>("[data-pick-cat]")
          : null;
      if (!pick) return;
      const input = mount.querySelector<HTMLInputElement>('input[name="category"]');
      if (input) input.value = pick.dataset.pickCat || "";
      for (const chip of mount.querySelectorAll<HTMLElement>("[data-pick-cat]")) {
        chip.classList.toggle("active", chip === pick);
      }
    });
  }
  return { render };
}
