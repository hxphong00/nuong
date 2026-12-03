import qrcode from "qrcode-generator";
import { api } from "../../shared/api";
import { can } from "../../shared/auth";
import type { Dashboard } from "../../shared/contracts";
import { element as $, esc, notice, setHtmlIfChanged } from "../../shared/dom";
import { message } from "../../shared/format";
import {
  actionButton as btn,
  modal,
  type ActionHandler,
  type FeatureContext,
  type FeatureScreen,
} from "../../shared/ui";

function qrSvg(url: string) {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  return code.createSvgTag(5, 20);
}

function qrNetworkNote(url: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
    ? '<p class="noprint">Mở quầy bằng địa chỉ mạng của máy trước khi in QR để điện thoại truy cập được.</p>'
    : "";
}

function qrModalHtml(tableId: string, lead: string, url: string, actionsHtml: string) {
  return `<h2>Bếp Than · Bàn ${esc(tableId)}</h2><p>${esc(lead)}</p><div class="qr">${qrSvg(url)}</div><p class="qr-address">Địa chỉ gọi món: ${esc(url)}</p>${actionsHtml}`;
}

function renderTables(dashboard: Dashboard) {
  const cards = dashboard.tables
    .map((t) => {
      const openOrBill = t.session_id
        ? `${can("table:open") ? btn("Mã QR", "qr", t.id) : ""}${can("cashier:quote") ? btn("Tính tiền", "bill", t.id) : ""}`
        : can("table:open")
          ? btn("Mở bàn", "open", t.id)
          : "";
      const fixedQr = can("table:open") ? btn("QR cố định dán bàn", "fixedqr", t.id) : "";
      return `<div class="card"><h3>Bàn ${esc(t.id)}</h3><p><span class="pill ${t.session_id ? "" : "warn"}">${t.session_id ? "Đang dùng" : "Bàn trống"}</span></p><div class="actions">${openOrBill}${fixedQr}</div></div>`;
    })
    .join("");
  setHtmlIfChanged($("view"), `<div class="grid tables">${cards}</div>`);
}

export async function enterTable(table: string) {
  $("title").textContent = "Bàn " + table;
  $("subtitle").textContent = "Mở thực đơn và gọi món ngay tại bàn.";
  $("context").textContent = "Khách tại bàn";
  const enter = async () => {
    notice("");
    setHtmlIfChanged($("view"), "<p>Đang mở thực đơn của bàn…</p>");
    try {
      const result = await api<{ token: string }>("/api/table/enter", { table });
      location.replace(location.pathname + "#ban=" + encodeURIComponent(result.token));
    } catch (err) {
      notice(message(err));
      setHtmlIfChanged(
        $("view"),
        '<div class="panel"><p>Chưa mở được thực đơn. Vui lòng thử lại hoặc gọi nhân viên hỗ trợ.</p><button id="retry-table" type="button">Thử mở lại thực đơn</button></div>',
      );
      $("retry-table").onclick = () => {
        void enter();
      };
    }
  };
  await enter();
}

export function createTables(
  context: Pick<FeatureContext, "getDashboard" | "refresh">,
): FeatureScreen {
  const handleAction: ActionHandler = async (a, v) => {
    const t = context.getDashboard().tables.find((table) => table.id === v);
    if (a === "open") {
      modal(
        `<h2>Mở bàn ${esc(v)}</h2><p>${btn("Gọi món lẻ", "starttable", v)}</p><label for="guests">Buffet · 299.000 đ/suất</label><p>Gồm ba chỉ bò, ba chỉ heo, cơm trộn và canh kim chi. Món ngoài gói tính riêng.</p><input id="guests" type="number" min="1" max="30" value="2"><p>${btn("Mở gói buffet", "startbuffet", v)}</p>`,
      );
      return true;
    }
    if (a === "starttable" || a === "startbuffet") {
      await api("/api/staff/open", {
        table: v,
        guests: a === "startbuffet" ? Number($<HTMLInputElement>("guests").value) : 0,
      });
      await context.refresh();
      await handleAction("qr", v);
      return true;
    }
    if (a === "fixedqr") {
      const url = (context.getDashboard().guest_url || location.origin) + "/#table=" + encodeURIComponent(v);
      modal(
        qrModalHtml(
          v,
          "Quét mã để mở thực đơn và gọi món ngay tại bàn. Không cần đăng nhập.",
          url,
          `${qrNetworkNote(url)}<p class="noprint"><a class="link" href="${esc(url)}" target="_blank" rel="noopener">Mở thực đơn bàn này</a></p>${btn("In QR dán bàn", "print", "", "noprint")}`,
        ),
      );
      return true;
    }
    if (a === "qr") {
      if (!t?.token) throw new Error("Phiên bàn đã thay đổi. Tải lại sơ đồ bàn.");
      const url = (context.getDashboard().guest_url || location.origin) + "/#ban=" + encodeURIComponent(t.token);
      modal(
        qrModalHtml(
          v,
          "Quét để gọi món ngay trong lượt ăn hiện tại.",
          url,
          `<div class="actions noprint"><a class="link" href="${esc(url)}" target="_blank" rel="noopener">Mở thực đơn</a>${qrNetworkNote(url)}${btn("In mã phiên", "print")}${btn("QR cố định dán bàn", "fixedqr", v)}</div>`,
        ),
      );
      return true;
    }
    return false;
  };
  return {
    handleAction,
    render: () => renderTables(context.getDashboard()),
  };
}
