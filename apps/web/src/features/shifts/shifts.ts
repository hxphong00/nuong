import { api } from "../../shared/api";
import { auth, can } from "../../shared/auth";
import { esc, mountView, notice } from "../../shared/dom";
import { money } from "../../shared/format";
import { bindFormSubmit, moneyInput, selectInput, textInput } from "../../shared/forms";
import { poll } from "../../shared/poll";
import { clearRequestKey, persistedRequestKey } from "../../shared/request-id";
import { statCards, submitButton as submit, type FeatureScreen } from "../../shared/ui";

const base = "/api/staff/";
type Shift = {
  id: string;
  opened_by: string;
  opening_cash: number;
  status: "open" | "closed";
  cash_sales: number;
  cash_in: number;
  cash_out: number;
  refund_total: number;
  expected_cash: number;
  actual_cash: number | null;
  variance: number | null;
};
const text = (label: string, name: string, required = true) =>
  textInput(label, name, "", `maxlength="250" ${required ? "required" : ""}`);
const cash = (label: string, name: string, minimum = 0) =>
  moneyInput(label, name, "", minimum);
let closedSummary: Shift | null = null;

function summary(s: Shift) {
  const cards: [string, string][] = [
    ["Tiền đầu ca", money(s.opening_cash)],
    ["Doanh thu tiền mặt", money(s.cash_sales)],
    ["Nộp quỹ", money(s.cash_in)],
    ["Chi quỹ", money(s.cash_out)],
    ["Đã hoàn tiền", money(s.refund_total)],
    ["Quỹ dự kiến", money(s.expected_cash)],
    ...(s.status === "closed"
      ? ([
          ["Tiền kiểm đếm", money(s.actual_cash ?? 0)],
          ["Chênh lệch", money(s.variance ?? 0)],
        ] as [string, string][])
      : []),
  ];
  return `<article class="panel"><h2>${s.status === "open" ? "Ca đang mở" : "Ca đã đóng"}</h2>
    <p>${esc(s.opened_by)} · Mã ca ${esc(s.id)}</p>${statCards(cards, "h3")}</article>`;
}

export function createShifts(): FeatureScreen {
  async function render() {
    const mount = mountView();
  const current = await api<{ id: string } | null>(base + "shifts/current");
  const s = current ? await api<Shift>(base + "shifts/" + encodeURIComponent(current.id)) : null;
  if (!mount.isConnected) return;
  mount.innerHTML =
    `<p>Nhân viên thực hiện: ${esc(auth.name)}</p>` +
    `<div data-shift-summary>${s ? summary(s) : closedSummary ? summary(closedSummary) : ""}</div>` +
    (s
      ? `<div class="grid"><form class="panel" data-operation="movement"><h2>Thu / chi quỹ</h2>
        ${selectInput("Loại giao dịch", "kind", [{ value: "in", label: "Nộp quỹ" }, { value: "out", label: "Chi quỹ" }], "in")}
        ${cash("Số tiền quỹ (đồng)", "amount", 1)}${text("Lý do thu chi", "reason")}${submit("Ghi giao dịch quỹ")}</form>
        <form class="panel" data-operation="close"><h2>Đối soát và đóng ca</h2>
        ${cash("Tiền kiểm đếm thực tế (đồng)", "actualCash")}${text("Lý do chênh lệch (bắt buộc nếu lệch quỹ)", "varianceNote", false)}
        <label><input type="checkbox" required> Tôi đã đối soát và xác nhận đóng ca</label>${submit("Xác nhận đóng ca")}</form></div>`
      : `<form class="panel" data-operation="open"><h2>Mở ca làm việc</h2>${cash("Tiền đầu ca (đồng)", "openingCash")}${submit("Mở ca làm việc")}</form>`) +
    (can("refund:approve")
      ? `<form class="panel" data-operation="refund"><h2>Hoàn tiền phiếu thu</h2>
      <p>Tra mã phiếu trong Quản trị → Lịch sử phiếu thu. Hoàn tiền được ghi vào quỹ ca hiện tại khi có ca đang mở.</p>
      ${text("Mã phiếu hoàn tiền", "receiptId")}${cash("Số tiền hoàn (đồng)", "amount", 1)}${text("Lý do hoàn tiền", "reason")}
      ${text("Người yêu cầu hoàn", "requestedBy")}
      <label><input type="checkbox" required> Đã kiểm tra phiếu và phê duyệt trả tiền cho khách</label>${submit("Xác nhận hoàn tiền")}</form>`
      : "");
  if (s)
    poll(mount, async () => {
      const latest = await api<Shift>(base + "shifts/" + encodeURIComponent(s.id));
      if (!mount.isConnected) return;
      mount.querySelector<HTMLElement>("[data-shift-summary]")!.innerHTML = summary(latest);
      if (latest.status === "closed") {
        for (const control of mount.querySelectorAll<
          HTMLInputElement | HTMLButtonElement | HTMLSelectElement
        >(
          "[data-operation=movement] input, [data-operation=movement] button, [data-operation=movement] select, [data-operation=close] input, [data-operation=close] button",
        ))
          control.disabled = true;
      }
    });

  bindFormSubmit(
    mount,
    async (form, fields) => {
      const kind = form.dataset.operation;
      const body: Record<string, string | number> = fields;
      for (const field of ["amount", "openingCash", "actualCash"])
        if (field in body) body[field] = Number(body[field]);
      const path = {
        open: "shifts/open",
        close: "shifts/close",
        movement: "shifts/movements",
        refund: "shifts/refunds",
      }[kind || ""];
      if (!path) return;
      let retrySlot = "";
      if (kind === "refund") {
        retrySlot = "refund-" + auth.key + ":" + JSON.stringify(body);
        body.requestId = persistedRequestKey(retrySlot);
      }
      const result = await api<Shift>(base + path, body);
      if (retrySlot) clearRequestKey(retrySlot);
      if (kind === "close") closedSummary = result;
      if (kind === "open") closedSummary = null;
      notice(
        kind === "refund"
          ? "Đã ghi nhận hoàn tiền."
          : kind === "close"
            ? "Đã đóng ca và lưu đối soát."
            : "Đã lưu thay đổi.",
      );
      if (mount.isConnected) await render();
    },
    { trim: true },
  );
  }
  return { render };
}
