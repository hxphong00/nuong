import { element, api, esc, notice, money, message } from "./shared";
import type { GuestReceipt, StaffQueue, ServiceRequest } from "./types";

export const engagement = (() => {
  const root = () => element("view");
  const labels = { help: "Gọi nhân viên", bill: "Yêu cầu thanh toán" };
  const stamp = (value: string) =>
    new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const call = <T = unknown>(action: string, body?: unknown) =>
    api<T>("/api/engage/" + action, body);
  const safe = (value: unknown) => esc(String(value));

  function reserve(view: HTMLElement) {
    view.innerHTML = `<form class="panel"><h2>Đặt bàn</h2>
      <label for="res-name">Tên người đặt</label><input id="res-name" name="name" maxlength="80" autocomplete="name" required>
      <label for="res-phone">Điện thoại liên hệ</label><input id="res-phone" name="phone" type="tel" autocomplete="tel" required>
      <label for="res-arrival">Ngày giờ đến (giờ Việt Nam)</label><input id="res-arrival" name="arrival" type="datetime-local" required>
      <label for="res-guests">Số khách</label><input id="res-guests" name="guests" type="number" min="1" max="99" value="2" required>
      <p>Quán sẽ xác nhận yêu cầu qua số điện thoại bạn cung cấp.</p><button>Gửi yêu cầu đặt bàn</button></form>`;
    const form = view.querySelector("form")!;
    let previous = "";
    let key = "";
    form.onsubmit = async (event) => {
      event.preventDefault();
      const fields = new FormData(form);
      const body = {
        ...Object.fromEntries(fields),
        guests: Number(fields.get("guests")),
      };
      const fingerprint = JSON.stringify(body);
      if (previous !== fingerprint) {
        key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
        previous = fingerprint;
      }
      form.querySelector("button")!.disabled = true;
      try {
        const result = await call<{ id: string }>("reserve", { ...body, key });
        if (form.isConnected)
          view.innerHTML = `<article class="panel"><h2>Quán đã nhận yêu cầu đặt bàn</h2>
          <p>Mã đặt bàn <strong>${safe(result.id)}</strong></p>
          <p>Vui lòng chờ nhân viên liên hệ xác nhận.</p></article>`;
      } catch (error) {
        notice(message(error));
      } finally {
        form.querySelector("button")!.disabled = false;
      }
    };
  }

  function showReceipt(section: HTMLElement, receipt: GuestReceipt | null) {
    if (!receipt) {
      section.innerHTML =
        '<p class="panel">Chưa tìm thấy biên nhận cho mã bàn này. Vui lòng liên hệ thu ngân.</p>';
      return;
    }
    const lines = receipt.items
      .map(
        (
          i,
        ) => `<div class="line actionline"><span>${safe(i.qty)} × ${safe(i.name)}
      <small>· ${safe(money(i.price))}/phần</small></span><strong>${safe(money(i.qty * i.price))}</strong></div>`,
      )
      .join("");
    section.innerHTML = `<article class="panel"><h2>Biên nhận bàn ${safe(receipt.table_id)}</h2>
      <p>${safe(stamp(receipt.paid_at))} · Mã ${safe(receipt.id)}</p>${lines}
      <p>Tiền món · ${safe(money(receipt.subtotal))}</p><p>Giảm giá · ${safe(money(receipt.discount))}</p>
      <strong>Đã thanh toán · ${safe(money(receipt.total))}</strong></article>`;
    if (receipt.reviewed) {
      section.insertAdjacentHTML(
        "beforeend",
        '<p class="panel">Quán đã nhận đánh giá của bàn. Cảm ơn bạn!</p>',
      );
      return;
    }
    section.insertAdjacentHTML(
      "beforeend",
      `<form class="panel"><h3>Bữa ăn của bạn thế nào?</h3>
      <label for="review-stars">Chấm điểm</label><select id="review-stars" name="stars" required>
      <option value="">Chọn số sao</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n} sao</option>`).join("")}</select>
      <label for="review-note">Góp ý riêng cho quán (tùy chọn)</label>
      <textarea name="comment" id="review-note" maxlength="500"></textarea><button>Gửi đánh giá</button></form>`,
    );
    const form = section.querySelector("form")!;
    form.onsubmit = async (event) => {
      event.preventDefault();
      const button = form.querySelector("button")!;
      button.disabled = true;
      try {
        const fields = new FormData(form);
        const updated = await call<{ receipt: GuestReceipt | null }>(
          "receipt",
          {
            stars: Number(fields.get("stars")),
            comment: fields.get("comment"),
          },
        );
        if (section.isConnected) showReceipt(section, updated.receipt);
      } catch (error) {
        notice(message(error));
        button.disabled = false;
      }
    };
  }

  async function render(mode: string) {
    const view = root();
    const section = document.createElement("section");
    view.replaceChildren(section);
    if (mode === "reserve") return reserve(section);
    const staff = mode === "service";
    if (!staff && mode !== "help" && mode !== "receipt") return;
    section.textContent = "Đang tải…";
    try {
      if (mode === "receipt") {
        const { receipt } = await call<{ receipt: GuestReceipt | null }>(
          "receipt",
        );
        if (section.isConnected) showReceipt(section, receipt);
        return;
      }
      if (staff) {
        const data = await call<StaffQueue>("queue");
        if (!section.isConnected) return;
        const requests = data.requests
          .map(
            (
              r,
            ) => `<div class="line actionline"><div><strong>Bàn ${safe(r.table_id)}</strong>
          · ${safe(labels[r.kind])}<br><small>${safe(stamp(r.created_at))}</small></div>
          <button data-action="resolve" data-id="${safe(r.id)}">Đã xử lý</button></div>`,
          )
          .join("");
        const reservations = data.reservations
          .map(
            (r) => `<article class="card">
          <h3>${safe(r.name)} · ${safe(r.guests)} khách</h3><div>${safe(stamp(r.arrival))}</div>
          <div>${safe(r.phone)} · ${safe(r.id)}</div><p>${r.status === "pending" ? "Chờ xác nhận" : "Đã xác nhận"}</p>
          <div class="actions"><button data-action="booking-state" data-id="${safe(r.id)}"
            data-status="${r.status === "pending" ? "confirmed" : "completed"}">${r.status === "pending" ? "Xác nhận đặt chỗ" : "Khách đã đến"}</button>
          <button class="secondary" data-action="booking-state" data-id="${safe(r.id)}" data-status="cancelled">Hủy đặt chỗ</button></div></article>`,
          )
          .join("");
        const reviews = data.reviews
          .map(
            (
              r,
            ) => `<article class="card"><strong>Bàn ${safe(r.table_id)} · ${safe(r.stars)}/5 sao</strong>
          <small>${safe(stamp(r.created_at))}</small>${r.comment ? `<p>${safe(r.comment)}</p>` : ""}</article>`,
          )
          .join("");
        section.innerHTML = `<div class="actionline"><h2>Yêu cầu tại bàn</h2><button data-action="refresh" class="secondary">Tải lại</button></div>
          <section class="panel">${requests || "Chưa có yêu cầu cần xử lý."}</section>
          <h2>Đặt chỗ</h2><div class="grid">${reservations || "Chưa có đặt chỗ chờ phục vụ."}</div>
          <h2 class="sectiontitle">Đánh giá gần đây</h2><div class="grid">${reviews || "Chưa có đánh giá."}</div>`;
      } else {
        const data = await call<{ requests: ServiceRequest[] }>("requests");
        if (!section.isConnected) return;
        const buttons = Object.entries(labels)
          .map(([kind, label]) => {
            const pending = data.requests.some(
              (r) => r.kind === kind && r.status === "pending",
            );
            return `<button data-action="requests" data-kind="${kind}" ${pending ? "disabled" : ""}>${label}${pending ? " · Đã gửi" : ""}</button>`;
          })
          .join("");
        const history = data.requests
          .map(
            (
              r,
            ) => `<div class="line">${safe(labels[r.kind])} · ${r.status === "done" ? "Đã xử lý" : "Đã gửi"}
          <br><small>${safe(stamp(r.created_at))}</small></div>`,
          )
          .join("");
        section.innerHTML = `<div class="panel"><h2>Hỗ trợ tại bàn</h2><div class="actions">${buttons}</div></div>
          <div class="actionline"><h3>Lịch sử yêu cầu</h3><button data-action="refresh" class="secondary">Tải lại</button></div>
          ${history || "<p>Chưa có yêu cầu.</p>"}`;
      }
      section.onclick = async (event) => {
        const button =
          event.target instanceof Element
            ? event.target.closest<HTMLButtonElement>("button[data-action]")
            : null;
        if (!button || button.disabled) return;
        const { action, id, kind, status } = button.dataset;
        if (
          status === "cancelled" &&
          !window.confirm("Hủy yêu cầu đặt chỗ này?")
        )
          return;
        button.disabled = true;
        try {
          if (action && action !== "refresh")
            await call(action, { id, kind, status });
          if (section.isConnected) await render(mode);
        } catch (error) {
          notice(message(error));
          button.disabled = false;
        }
      };
    } catch (error) {
      if (section.isConnected) {
        section.textContent = "";
        notice(message(error));
      }
    }
  }
  return { render };
})();
