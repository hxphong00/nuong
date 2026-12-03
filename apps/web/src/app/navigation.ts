import { can } from "../shared/auth";
import { element, setHtmlIfChanged } from "../shared/dom";
import { actionButton } from "../shared/ui";

export function navigationEntries(staff: boolean, tableToken: string) {
  if (staff) return [
    ["tables", "Sơ đồ bàn"], ["kitchen", "Bếp"], ["service", "Lễ tân"],
    ["products", "Thực đơn"], ["report", "Thu ngân"], ["admin", "Quản trị"],
    ["shifts", "Ca và quỹ"], ["stations", "Trạm bếp"], ["accounts", "Nhân viên"],
  ].filter(([id]) => ({
    tables: can("table:open") || can("cashier:quote"),
    kitchen: can("kitchen:view") || can("order:serve"),
    service: can("engage:manage"), products: can("menu:availability"),
    report: can("report:view"), admin: can("admin:manage"), shifts: can("shift:manage"),
    stations: can("kitchen:view"), accounts: can("staff:manage"),
  })[id]);
  return tableToken ? [["menu", "Chọn món"], ["history", "Món đã gọi"], ["help", "Gọi nhân viên"]]
    : [["reserve", "Đặt bàn"]];
}
export function renderNavigation(staff: boolean, tableToken: string, page: string) {
  setHtmlIfChanged(
    element("nav"),
    navigationEntries(staff, tableToken)
      .map(([id, label]) => actionButton(label, "page", id, "tab " + (page === id ? "active" : "")))
      .join("") + (staff ? actionButton("Kết ca trên máy", "logout") : ""),
  );
}
