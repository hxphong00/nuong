import { element, api, esc, notice, money, message } from "./shared";
import type {
  Catalog,
  CashReceipt,
  Item,
  Product,
  Voucher,
  ReceiptPage,
  Rewards,
} from "./types";

export const admin = (() => {
  const base = "/api/staff/admin/";
  const tabs = {
    products: "Danh mục món",
    vouchers: "Chiến dịch voucher",
    rewards: "Đổi điểm",
    receipts: "Lịch sử phiếu thu",
  };
  let tab = "products",
    term = "",
    before: string | null = null,
    cursors: (string | null)[] = [];
  let catalog: Catalog,
    root: HTMLElement,
    rewardMember = "";
  const button = (
    caption: string,
    action: string,
    id: string | number = "",
    active = false,
  ) =>
    `<button type="button" class="${active ? "tab active" : "secondary"}" data-admin="${action}" data-id="${esc(id)}">${esc(caption)}</button>`;
  const date = (value: string) =>
    new Date(
      value.includes("T") ? value : value.replace(" ", "T") + "Z",
    ).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
  const input = (
    label: string,
    name: string,
    value: string | number,
    attributes: string,
  ) =>
    `<label>${label}<input name="${name}" value="${esc(value)}" ${attributes}></label>`;
  const amount = (
    label: string,
    name: string,
    value: string | number,
    min = 0,
  ) =>
    input(
      label,
      name,
      value,
      `type="number" min="${min}" max="1000000000" step="1" required`,
    );
  const state = (label: string, name: string, value: number | boolean) =>
    `<label>${label}<select name="${name}"><option value="1" ${value ? "selected" : ""}>Bật</option><option value="0" ${value ? "" : "selected"}>Tắt</option></select></label>`;

  function showEditor(
    kind: "product" | "voucher",
    record?: Product | Voucher | null,
  ) {
    const item: Partial<Product & Voucher> = record || {};
    const isProduct = kind === "product";
    const fields = isProduct
      ? input("Tên món", "name", item.name || "", 'required maxlength="100"') +
        input(
          "Nhóm món",
          "category",
          item.category || "",
          'required maxlength="60"',
        ) +
        `<label>Mô tả<textarea name="description" maxlength="500">${esc(item.description || "")}</textarea></label>` +
        amount("Giá một phần (đồng)", "price", item.price ?? "") +
        state("Đang bán", "available", item.available ?? true)
      : input(
          "Mã voucher",
          "code",
          item.code || "",
          record
            ? "readonly"
            : 'required maxlength="32" pattern="[A-Za-z0-9_\\-]+"',
        ) +
        amount("Số tiền giảm (đồng)", "discount", item.discount ?? "", 1) +
        amount("Giá trị đơn tối thiểu (đồng)", "minimum", item.minimum ?? 0) +
        amount(
          "Tổng số lượt được dùng",
          "max_uses",
          item.max_uses ?? "",
          Math.max(1, item.used || 0),
        ) +
        state("Cho phép sử dụng", "active", item.active ?? true);
    root.querySelector<HTMLElement>(".admin-content")!.innerHTML =
      `<form class="panel" data-form="${kind}" data-existing="${record ? "1" : ""}" data-id="${esc(item.id || "")}">
        <h2>${record ? "Chỉnh sửa" : "Thêm"} ${isProduct ? "món" : "voucher"}</h2>${fields}
        <p class="actions"><button class="hot">Lưu thay đổi</button>${button("Quay lại", "back")}</p></form>`;
  }

  function listCatalog() {
    const isProduct = tab === "products";
    const cards = isProduct
      ? catalog.products.map(
          (p) =>
            `<article class="card"><small>${esc(p.category)}</small><h3>${esc(p.name)}</h3><p>${esc(p.description)}</p>
       <p>${money(p.price)} · ${p.available ? "Đang bán" : "Hết món"}</p>${button("Chỉnh sửa", "edit", p.id)}</article>`,
        )
      : catalog.vouchers.map(
          (
            v,
          ) => `<article class="card"><h3>${esc(v.code)}</h3><p>Giảm ${money(v.discount)} từ ${money(v.minimum)}</p>
       <p>${v.used}/${v.max_uses} lượt · ${v.active ? "Đang mở" : "Đã tắt"}</p>${button("Chỉnh sửa", "edit", v.code)}</article>`,
        );
    return `<div class="actions">${button(isProduct ? "Thêm món" : "Tạo voucher", "new")}</div><p></p>
      <div class="grid">${cards.join("") || "Danh sách trống."}</div>`;
  }

  function listReceipts(result: ReceiptPage) {
    const cards = result.receipts.map(
      (
        r,
      ) => `<article class="panel"><div class="actionline"><h3>Bàn ${esc(r.table_id)}</h3>
      <b>${money(r.total)}</b></div><p>${esc(date(r.paid_at))} · ${esc(r.member || "Khách vãng lai")}</p>
      <p>Mã phiếu ${esc(r.id)}</p>${button("Chi tiết phiếu", "detail", r.id)}</article>`,
    );
    return `<form class="panel" data-form="search">${input("Tra theo mã phiếu, mã bàn hoặc mã hội viên", "q", term, 'maxlength="64"')}
      <p></p><button>Tìm phiếu</button></form>${cards.join("") || "<p>Chưa có phiếu thu phù hợp.</p>"}
      <div class="actions">${cursors.length ? button("Trang trước", "previous") : ""}
      ${result.next ? button("Trang sau", "next", result.next) : ""}</div>`;
  }

  function rewardPanel(result: Rewards) {
    const m = result.member;
    const lookup = `<form class="panel" data-form="member">${input("Mã hội viên", "member", rewardMember, 'maxlength="32" required')}
      <p></p><button>Tra cứu điểm và voucher</button></form>`;
    if (!m) return lookup;
    const history = m.history.map(
      (r) => `<article class="card"><h3>${esc(r.voucher)}</h3>
      <p>Giảm ${money(r.discount)} từ ${money(r.minimum)}</p><p>Đã đổi ${r.points_spent} điểm · ${esc(date(r.issued_at))}</p>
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
    const view = element("view");
    const mount = document.createElement("section");
    view.replaceChildren(mount);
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
          await api<Rewards>(
            base + "rewards?member=" + encodeURIComponent(rewardMember),
          ),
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
    mount.onclick = async (e) => {
      const b =
        e.target instanceof Element
          ? e.target.closest<HTMLButtonElement>("[data-admin]")
          : null;
      if (!b) return;
      b.disabled = true;
      try {
        const action = b.dataset.admin,
          id = b.dataset.id || "";
        if (action === "tab") tab = id;
        if (action === "redeem") {
          const retrySlot = "reward-request-" + id;
          let key = sessionStorage.getItem(retrySlot);
          if (!key) {
            key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
              n.toString(16).padStart(2, "0"),
            ).join("");
            sessionStorage.setItem(retrySlot, key);
          }
          const issued = await api<{ voucher: string }>(
            base + "rewards/redeem",
            {
              member: id,
              key,
            },
          );
          sessionStorage.removeItem(retrySlot);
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
          const { receipt: r, items } = await api<{
            receipt: CashReceipt;
            items: Item[];
          }>(base + "receipt?id=" + encodeURIComponent(id));
          if (!mount.isConnected) return;
          mount.querySelector<HTMLElement>(".admin-content")!.innerHTML =
            `<article class="panel"><h2>Phiếu thu · Bàn ${esc(r.table_id)}</h2>
            <p>Mã phiếu ${esc(r.id)}</p><p>${esc(date(r.paid_at))} · Tiền mặt</p>
            ${items.map((i) => `<div class="actionline line"><span>${esc(i.name)} × ${i.qty}</span><b>${money(i.qty * i.price)}</b></div>`).join("")}
            <p>Tiền món ${money(r.subtotal)}</p><p>Giảm giá ${money(r.discount)} ${esc(r.voucher || "")}</p>
            <h3>Thực thu ${money(r.total)}</h3><p>${esc(r.member || "Khách vãng lai")} · ${r.points_earned} điểm</p>
            ${button("Trở về danh sách", "back")}</article>`;
          return;
        }
        await render();
      } catch (err) {
        notice(message(err));
      } finally {
        b.disabled = false;
      }
    };
    mount.onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const save = form.querySelector<HTMLButtonElement>(
        "button[type=submit],button:not([type])",
      );
      if (!save || save.disabled) return;
      save.disabled = true;
      const body: Record<string, string | number | boolean> = {};
      for (const [name, value] of new FormData(form))
        body[name] = String(value);
      try {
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
            body.available = body.available === "1";
          } else body.active = body.active === "1";
          await api(base + kind + "/" + (editing ? "update" : "create"), body);
          notice("Đã lưu thay đổi.");
        }
        if (mount.isConnected) await render();
      } catch (err) {
        notice(message(err));
      } finally {
        save.disabled = false;
      }
    };
  }
  return { render };
})();
