import { api } from "../../shared/api";
import type { GuestReceipt, ServiceRequest, StaffQueue } from "../../shared/contracts";
import { esc, mountView, notice } from "../../shared/dom";
import { dateTime, message, money } from "../../shared/format";
import { bindFormSubmit, selectInput, textInput, textareaInput } from "../../shared/forms";
import { requestId } from "../../shared/request-id";
import { bindActionClick, dataButton, receiptLines, type FeatureScreen } from "../../shared/ui";

export function createEngagement(): FeatureScreen {
  const labels = { help: "Gọi nhân viên", bill: "Yêu cầu thanh toán" };
  const call = <T = unknown>(action: string, body?: unknown) =>
    api<T>("/api/engage/" + action, body);

  function reserve(section: HTMLElement) {
    section.innerHTML = `<form class="panel"><h2>Đặt bàn</h2>
      ${textInput("Tên người đặt", "name", "", 'id="res-name" maxlength="80" autocomplete="name" required')}
      ${textInput("Điện thoại liên hệ", "phone", "", 'id="res-phone" type="tel" autocomplete="tel" required')}
      ${textInput("Ngày giờ đến (giờ Việt Nam)", "arrival", "", 'id="res-arrival" type="datetime-local" required')}
      ${textInput("Số khách", "guests", 2, 'id="res-guests" type="number" min="1" max="99" required')}
      <p>Quán sẽ xác nhận yêu cầu qua số điện thoại bạn cung cấp.</p><button>Gửi yêu cầu đặt bàn</button></form>`;
    let previous = "";
    let key = "";
    bindFormSubmit(section, async (form, fields) => {
      const body = { ...fields, guests: Number(fields.guests) };
      const fingerprint = JSON.stringify(body);
      if (previous !== fingerprint) {
        key = requestId();
        previous = fingerprint;
      }
      const result = await call<{ id: string }>("reserve", { ...body, key });
      if (form.isConnected)
        section.innerHTML = `<article class="panel"><h2>Quán đã nhận yêu cầu đặt bàn</h2>
          <p>Mã đặt bàn <strong>${esc(result.id)}</strong></p>
          <p>Vui lòng chờ nhân viên liên hệ xác nhận.</p></article>`;
    });
  }

  function showReceipt(section: HTMLElement, receipt: GuestReceipt | null) {
    if (!receipt) {
      section.innerHTML =
        '<p class="panel">Chưa tìm thấy biên nhận cho mã bàn này. Vui lòng liên hệ thu ngân.</p>';
      return;
    }
    section.innerHTML = `<article class="panel"><h2>Biên nhận bàn ${esc(receipt.table_id)}</h2>
      <p>${esc(dateTime(receipt.paid_at))} · Mã ${esc(receipt.id)}</p>${receiptLines(receipt.items, true)}
      <p>Tiền món · ${esc(money(receipt.subtotal))}</p><p>Giảm giá · ${esc(money(receipt.discount))}</p>
      <strong>Đã thanh toán · ${esc(money(receipt.total))}</strong></article>`;
    if (receipt.reviewed) {
      section.insertAdjacentHTML(
        "beforeend",
        '<p class="panel">Quán đã nhận đánh giá của bàn. Cảm ơn bạn!</p>',
      );
      return;
    }
    const starsOptions = [
      { value: "", label: "Chọn số sao" },
      ...[1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n} sao` })),
    ];
    section.insertAdjacentHTML(
      "beforeend",
      `<form class="panel"><h3>Bữa ăn của bạn thế nào?</h3>
      ${selectInput("Chấm điểm", "stars", starsOptions, "", 'id="review-stars" required')}
      ${textareaInput("Góp ý riêng cho quán (tùy chọn)", "comment", "", 'id="review-note" maxlength="500"')}
      <button>Gửi đánh giá</button></form>`,
    );
    bindFormSubmit(section, async (_form, fields) => {
      const updated = await call<{ receipt: GuestReceipt | null }>("receipt", {
        stars: Number(fields.stars),
        comment: fields.comment,
      });
      if (section.isConnected) showReceipt(section, updated.receipt);
    });
  }

  async function render(mode = "reserve") {
    const section = mountView("");
    if (mode === "reserve") return reserve(section);
    const staff = mode === "service";
    if (!staff && mode !== "help" && mode !== "receipt") return;
    section.textContent = "Đang tải…";
    try {
      if (mode === "receipt") {
        const { receipt } = await call<{ receipt: GuestReceipt | null }>("receipt");
        if (section.isConnected) showReceipt(section, receipt);
        return;
      }
      if (staff) {
        const data = await call<StaffQueue>("queue");
        if (!section.isConnected) return;
        const requests = data.requests
          .map(
            (r) => `<div class="line actionline"><div><strong>Bàn ${esc(r.table_id)}</strong>
          · ${esc(labels[r.kind])}<br><small>${esc(dateTime(r.created_at))}</small></div>
          ${dataButton("Đã xử lý", { action: "resolve", id: r.id }, "")}</div>`,
          )
          .join("");
        const reservations = data.reservations
          .map(
            (r) => `<article class="card">
          <h3>${esc(r.name)} · ${esc(r.guests)} khách</h3><div>${esc(dateTime(r.arrival))}</div>
          <div>${esc(r.phone)} · ${esc(r.id)}</div><p>${r.status === "pending" ? "Chờ xác nhận" : "Đã xác nhận"}</p>
          <div class="actions">${dataButton(
            r.status === "pending" ? "Xác nhận đặt chỗ" : "Khách đã đến",
            {
              action: "booking-state",
              id: r.id,
              status: r.status === "pending" ? "confirmed" : "completed",
            },
            "",
          )}
          ${dataButton("Hủy đặt chỗ", { action: "booking-state", id: r.id, status: "cancelled" })}</div></article>`,
          )
          .join("");
        const reviews = data.reviews
          .map(
            (r) => `<article class="card"><strong>Bàn ${esc(r.table_id)} · ${esc(r.stars)}/5 sao</strong>
          <small>${esc(dateTime(r.created_at))}</small>${r.comment ? `<p>${esc(r.comment)}</p>` : ""}</article>`,
          )
          .join("");
        section.innerHTML = `<div class="actionline"><h2>Yêu cầu tại bàn</h2>${dataButton("Tải lại", { action: "refresh" })}</div>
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
            return `<button type="button" data-action="requests" data-kind="${kind}" ${pending ? "disabled" : ""}>${label}${pending ? " · Đã gửi" : ""}</button>`;
          })
          .join("");
        const history = data.requests
          .map(
            (r) => `<div class="line">${esc(labels[r.kind])} · ${r.status === "done" ? "Đã xử lý" : "Đã gửi"}
          <br><small>${esc(dateTime(r.created_at))}</small></div>`,
          )
          .join("");
        section.innerHTML = `<div class="panel"><h2>Hỗ trợ tại bàn</h2><div class="actions">${buttons}</div></div>
          <div class="actionline"><h3>Lịch sử yêu cầu</h3>${dataButton("Tải lại", { action: "refresh" })}</div>
          ${history || "<p>Chưa có yêu cầu.</p>"}`;
      }
      bindActionClick(section, "button[data-action]", async (button) => {
        const { action, id, kind, status } = button.dataset;
        if (status === "cancelled" && !window.confirm("Hủy yêu cầu đặt chỗ này?"))
          return;
        if (action && action !== "refresh") await call(action, { id, kind, status });
        if (section.isConnected) await render(mode);
      });
    } catch (error) {
      if (section.isConnected) {
        section.textContent = "";
        notice(message(error));
      }
    }
  }
  return { render };
}
