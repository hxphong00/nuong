import { api } from "../../shared/api";
import { can } from "../../shared/auth";
import type { CashReceipt, Report, Totals } from "../../shared/contracts";
import { element as $, esc, setHtmlIfChanged, setViewText } from "../../shared/dom";
import { money } from "../../shared/format";
import {
  actionButton as btn,
  itemLines,
  modal,
  statCards,
  type ActionHandler,
  type FeatureContext,
  type FeatureScreen,
} from "../../shared/ui";

function renderReport(report: Report | null) {
  if (!report) {
    setViewText("Tài khoản không có quyền xem báo cáo.");
    return;
  }
  const items =
    report.top_items
      .map(
        (i) =>
          `<div class="actionline line"><b>${esc(i.name)}</b><span>${i.qty} phần · ${money(i.amount)}</span></div>`,
      )
      .join("") || "Chưa có hóa đơn.";
  setHtmlIfChanged(
    $("view"),
    statCards([
      ["Tiền đã thu", money(report.total)],
      ["Tiền đã hoàn", money(report.refund_total)],
      ["Doanh thu sau hoàn", money(report.net_total)],
      ["Hóa đơn", report.receipt_count],
      ["Giảm giá", money(report.discount)],
      ["Điểm đã cộng", report.points_earned],
    ]) +
      `<h2 class="sectiontitle">Món đã thanh toán</h2><div class="panel">${items}</div><label for="memberLookup">Tra điểm hội viên</label><input id="memberLookup" maxlength="32"><p>${btn("Tra điểm", "lookup")}</p>`,
  );
}

export function createBilling(
  context: Pick<FeatureContext, "getDashboard" | "refresh">,
): FeatureScreen {
  const handleAction: ActionHandler = async (a, v) => {
    if (!["bill", "empty", "quote", "pay", "lookup"].includes(a)) return false;
    const t = context.getDashboard().tables.find((table) => table.id === v);
    if (a === "bill") {
      if (!t?.session_id) throw new Error("Phiên bàn đã kết thúc.");
      const orders = context
        .getDashboard()
        .tickets.filter((i) => i.table_id === v && i.session_id === t.session_id);
      const total = orders
        .flatMap((i) => i.items)
        .reduce((s, i) => s + i.price * i.qty, 0);
      const body = total
        ? `<p>Tiền món <b>${money(total)}</b></p><label for="member">Mã hội viên (tùy chọn)</label><input id="member" maxlength="32"><label for="voucher">Voucher (tùy chọn)</label><input id="voucher" maxlength="32"><p>${btn("Xem tiền cần thu", "quote", t.session_id, "hot")}</p>`
        : can("table:close_empty")
          ? btn("Đóng bàn trống", "empty", t.session_id)
          : "<p>Bàn chưa có món. Nhờ nhân viên phục vụ đóng bàn trống.</p>";
      modal(`<h2>Tính tiền · ${esc(v)}</h2>${orders.map((order) => itemLines(order.items)).join("")}${body}`);
      return true;
    }
    if (a === "empty") {
      await api("/api/staff/close-empty", { session: v });
      $<HTMLDialogElement>("modal").close();
    }
    if (a === "quote") {
      const params = {
        session: v,
        member: $<HTMLInputElement>("member").value,
        voucher: $<HTMLInputElement>("voucher").value,
      };
      const r = await api<Totals>("/api/staff/quote", params);
      modal(
        `<h2>Xác nhận thu tiền mặt</h2><p>Tiền món ${money(r.subtotal)}</p><p>Giảm ${money(r.discount)}</p><h3>Cần thu ${money(r.total)}</h3>${btn("Đã nhận đủ tiền mặt", "pay", JSON.stringify({ ...params, expected: r.total }), "hot")}`,
      );
      return true;
    }
    if (a === "pay") {
      const r = await api<CashReceipt>("/api/staff/checkout", JSON.parse(v));
      modal(
        `<h2>Đã thanh toán</h2><p>Phiếu ${esc(r.id)}</p><p>Thực thu <b>${money(r.total)}</b></p><p>Điểm cộng: ${r.points_earned}</p>`,
      );
    }
    if (a === "lookup") {
      const r = await api<{ code: string; points: number }>(
        "/api/staff/balance?member=" + encodeURIComponent($<HTMLInputElement>("memberLookup").value),
      );
      modal(`<h2>${esc(r.code)}</h2><p>${r.points} điểm</p>`);
      return true;
    }
    await context.refresh();
    return true;
  };
  return {
    handleAction,
    render: () => renderReport(context.getDashboard().report),
  };
}
