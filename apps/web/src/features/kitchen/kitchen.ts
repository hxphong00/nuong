import { api } from "../../shared/api";
import { can } from "../../shared/auth";
import type { Ticket } from "../../shared/contracts";
import { element as $, esc, setHtmlIfChanged } from "../../shared/dom";
import { money, timeOnly } from "../../shared/format";
import {
  ADVANCE_ORDER_LABEL,
  NEXT_ORDER_STATUS,
  canAdvanceOrder,
} from "../../shared/order-workflow";
import {
  actionButton as btn,
  itemLines,
  modal,
  type ActionHandler,
  type FeatureContext,
  type FeatureScreen,
} from "../../shared/ui";

const statuses = {
  received: "Đã gọi món",
  cooking: "Đang chế biến",
  ready: "Chờ phục vụ",
  served: "Đã phục vụ",
};
const prints = {
  pending: "Chờ in",
  sending: "Đang gửi máy in",
  spooled: "Đã gửi hàng in",
  uncertain: "Cần kiểm tra máy",
  confirmed: "Đã xác nhận phiếu",
};

function renderTickets(tickets: Ticket[], staff: boolean) {
  const cards = tickets
    .filter((t) => !staff || t.print_state)
    .map((t) => {
      const heading = staff ? `Bàn ${esc(t.table_id)}` : `Lần gọi ${esc(t.id.slice(-5))}`;
      const noteHtml = t.note ? `<p class="kitchen">Ghi chú: ${esc(t.note)}</p>` : "";
      const staffActions = staff
        ? `<div class="actions"><small>${t.print_state ? prints[t.print_state] : ""}</small>${can("kitchen:view") ? btn("Phiếu bếp", "ticket", t.id) : ""}${canAdvanceOrder(t.status, can) ? btn(ADVANCE_ORDER_LABEL[t.status]!, "advance", t.id, "hot") : ""}</div>`
        : "";
      return `<article class="panel"><div class="actionline"><h3>${heading}</h3><span class="pill">${statuses[t.status]}</span></div><small>${timeOnly(t.created_at)} · #${esc(t.id.slice(-5))}</small>${itemLines(t.items)}${noteHtml}${staffActions}</article>`;
    })
    .join("");
  const sumBar =
    !staff && tickets.length
      ? `<div class="panel actionline"><b>Tạm tính cả bàn</b><b>${money(tickets.flatMap((t) => t.items).reduce((a, i) => a + i.price * i.qty, 0))}</b></div>`
      : "";
  setHtmlIfChanged($("view"), sumBar + (cards || "<p>Chưa có lượt gọi món.</p>"));
}

export function createKitchen(
  context: Pick<FeatureContext, "refresh"> & { getTickets: () => Ticket[]; isStaff: () => boolean },
): FeatureScreen {
  const handleAction: ActionHandler = async (a, v) => {
    if (!["ticket", "confirmprint", "advance"].includes(a)) return false;
    const ticket = context.getTickets().find((ticket) => ticket.id === v);
    if (a === "ticket") {
      if (!ticket?.print_state) throw new Error("Thiếu phiếu bếp.");
      const confirmBtn = ["pending", "uncertain", "spooled"].includes(ticket.print_state)
        ? btn("Đã kiểm tra phiếu giấy", "confirmprint", v)
        : "";
      modal(
        `<h2>Phiếu bếp · ${esc(ticket.table_id)}</h2><small>#${esc(v)}</small>${itemLines(ticket.items)}<p class="kitchen">${esc(ticket.note)}</p><div class="actions noprint">${btn("In phiếu", "print")}${confirmBtn}</div>`,
      );
      return true;
    }
    if (a === "confirmprint") {
      await api("/api/staff/print-confirm", { id: v });
      $<HTMLDialogElement>("modal").close();
    }
    if (a === "advance") {
      const next = ticket ? NEXT_ORDER_STATUS[ticket.status] : undefined;
      if (!next) return true;
      await api("/api/staff/advance", { id: v, status: next });
    }
    await context.refresh();
    return true;
  };
  return {
    handleAction,
    render: () => renderTickets(context.getTickets(), context.isStaff()),
  };
}
