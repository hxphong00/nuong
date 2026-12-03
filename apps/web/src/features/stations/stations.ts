import { api } from "../../shared/api";
import { can } from "../../shared/auth";
import type { Dashboard, OrderStatus } from "../../shared/contracts";
import { esc, mountView, notice } from "../../shared/dom";
import { message } from "../../shared/format";
import { bindFormSubmit, selectInput } from "../../shared/forms";
import {
  ADVANCE_ORDER_LABEL,
  NEXT_ORDER_STATUS,
  canAdvanceOrder,
} from "../../shared/order-workflow";
import { poll } from "../../shared/poll";
import { bindActionClick, dataButton, submitButton as submit, type FeatureContext, type FeatureScreen } from "../../shared/ui";

const base = "/api/staff/";
type Station = { id: string; name: string };
type StationTicket = {
  id: string;
  table_id: string;
  station_name: string;
  status: OrderStatus;
  note: string | null;
  items: { name: string; qty: number }[];
};
const labels: Record<OrderStatus, string> = {
  received: "Đã nhận",
  cooking: "Đang làm",
  ready: "Chờ phục vụ",
  served: "Đã phục vụ",
};
let stationId = "";

function stationCards(tickets: StationTicket[]) {
  return (
    tickets
      .map(
        (t) => `<article class="panel"><h3>${esc(t.station_name)} · Bàn ${esc(t.table_id)}</h3><p>${labels[t.status]} · #${esc(t.id)}</p>
        ${t.items.map((i) => `<p>${esc(i.name)} × ${i.qty}</p>`).join("")}${t.note ? `<p class="kitchen">Ghi chú: ${esc(t.note)}</p>` : ""}
        ${canAdvanceOrder(t.status, can) ? dataButton(ADVANCE_ORDER_LABEL[t.status]!, { "station-ticket": t.id, next: NEXT_ORDER_STATUS[t.status]! }, "") : ""}</article>`,
      )
      .join("") || "<p>Chưa có phiếu tại trạm này.</p>"
  );
}

export function createStations(
  context: Pick<FeatureContext, "getDashboard">,
): FeatureScreen {
  async function render() {
    const dashboard = context.getDashboard();
    const mount = mountView();
  const [stations, tickets] = await Promise.all([
    api<Station[]>(base + "stations"),
    api<StationTicket[]>(
      base + "stations/tickets" + (stationId ? "?stationId=" + encodeURIComponent(stationId) : ""),
    ),
  ]);
  if (!mount.isConnected) return;
  const stationOptions = stations.map((s) => ({ value: s.id, label: s.name }));
  const orderOptions = [
    { value: "", label: "Chọn đơn cần chia" },
    ...dashboard.tickets
      .filter((t) => t.status !== "served")
      .map((t) => ({ value: t.id, label: `Bàn ${t.table_id} · #${t.id}` })),
  ];
  const productOptions = [
    { value: "", label: "Chọn món" },
    ...dashboard.menu.map((p) => ({ value: p.id, label: p.name })),
  ];
  mount.innerHTML =
    `<form class="panel" data-operation="filter">
      ${selectInput("Lọc trạm bếp", "stationId", [{ value: "", label: "Tất cả trạm" }, ...stationOptions], stationId)}
      ${submit("Xem phiếu trạm")}</form>
      <div class="grid" data-station-list>${stationCards(tickets)}</div>` +
    (can("kitchen:advance")
      ? `<form class="panel" data-operation="route"><h2>Chia đơn vào trạm</h2><p>Mỗi đơn được chia một lần theo phân công món tại thời điểm chia.</p>
      ${selectInput("Đơn gọi món", "orderId", orderOptions, "", "required")}
      ${submit("Chia đơn vào trạm")}</form>`
      : "") +
    (can("admin:manage")
      ? `<form class="panel" data-operation="assignment"><h2>Phân công món vào trạm</h2><p>Áp dụng khi chia các đơn tiếp theo. Phiếu đã chia giữ nguyên trạm.</p>
      ${selectInput("Món cần phân công", "productId", productOptions, "", "required")}
      <p data-routing aria-live="polite"></p>
      ${selectInput("Trạm nhận món", "stationId", stationOptions, "", "required")}
      ${submit("Lưu phân công")}</form>`
      : "");

  poll(mount, async () => {
    const latest = await api<StationTicket[]>(
      base + "stations/tickets" + (stationId ? "?stationId=" + encodeURIComponent(stationId) : ""),
    );
    if (mount.isConnected && !mount.querySelector("button:disabled"))
      mount.querySelector<HTMLElement>("[data-station-list]")!.innerHTML = stationCards(latest);
  });

  mount.onchange = async (e) => {
    const select = e.target;
    if (!(select instanceof HTMLSelectElement) || select.name !== "productId") return;
    const output = mount.querySelector<HTMLElement>("[data-routing]")!;
    output.textContent = "";
    if (!select.value) return;
    const product = select.value;
    try {
      const routing = await api<{ stationId: string }>(
        base + "stations/product/" + encodeURIComponent(product),
      );
      if (!mount.isConnected || select.value !== product) return;
      output.textContent =
        "Trạm hiện tại: " + (stations.find((s) => s.id === routing.stationId)?.name ?? routing.stationId);
      (select.form!.elements.namedItem("stationId") as HTMLSelectElement).value = routing.stationId;
    } catch (err) {
      notice(message(err));
    }
  };

  bindActionClick(mount, "[data-station-ticket]", async (button) => {
    await api(base + "stations/advance", {
      ticketId: button.dataset.stationTicket,
      status: button.dataset.next,
    });
    notice("Đã cập nhật phiếu trạm.");
    const latest = await api<StationTicket[]>(
      base + "stations/tickets" + (stationId ? "?stationId=" + encodeURIComponent(stationId) : ""),
    );
    if (mount.isConnected)
      mount.querySelector<HTMLElement>("[data-station-list]")!.innerHTML = stationCards(latest);
  });

  bindFormSubmit(
    mount,
    async (form, fields) => {
      const kind = form.dataset.operation;
      if (kind === "filter") stationId = fields.stationId;
      else {
        const path = { route: "stations/route", assignment: "stations/assignment" }[kind || ""];
        if (!path) return;
        await api(base + path, fields);
        notice("Đã lưu thay đổi.");
      }
      if (mount.isConnected) await render();
    },
    { trim: true },
  );
  }
  return { render };
}
