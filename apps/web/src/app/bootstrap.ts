import { createAccounts } from "../features/accounts/accounts";
import { createAdmin } from "../features/admin/admin";
import { logout, renderLogin } from "../features/auth/auth";
import { createBilling } from "../features/billing/billing";
import { createEngagement } from "../features/engagement/engagement";
import { createKitchen } from "../features/kitchen/kitchen";
import { createOrdering } from "../features/ordering/ordering";
import { createShifts } from "../features/shifts/shifts";
import { createStations } from "../features/stations/stations";
import { createTables, enterTable } from "../features/tables/tables";
import { api, configureApi } from "../shared/api";
import { auth } from "../shared/auth";
import type { Dashboard, Menu } from "../shared/contracts";
import { element as $, isActionBusy, notice, runWithDisabledButton, setViewText } from "../shared/dom";
import { message } from "../shared/format";
import { startBackgroundPoll } from "../shared/poll";
import type { FeatureContext, FeatureScreen } from "../shared/ui";
import { navigationEntries, renderNavigation } from "./navigation";

const staff = location.pathname === "/staff";
const params = new URLSearchParams(location.hash.slice(1));
const token = params.get("ban") || "";
const fixedTable = params.get("table");
configureApi({ staff, tableToken: token, getStaffKey: () => auth.key });
const data: Dashboard & { table: string } = {
  table: "",
  menu: [],
  tickets: [],
  tables: [],
  report: {
    total: 0,
    refund_total: 0,
    net_total: 0,
    receipt_count: 0,
    discount: 0,
    points_earned: 0,
    top_items: [],
  },
};
let page = staff ? "tables" : token ? "menu" : "reserve";

const context: FeatureContext = {
  getDashboard: () => data,
  refresh,
  render,
  setPage: (value) => {
    page = value;
  },
};
const ordering = createOrdering({ ...context, tableToken: token, getMenu: () => data.menu });
const tables = createTables(context);
const kitchen = createKitchen({ ...context, getTickets: () => data.tickets, isStaff: () => staff });
const billing = createBilling(context);
const admin = createAdmin();
const engagement = createEngagement();
const accounts = createAccounts();
const shifts = createShifts();
const stations = createStations(context);

const screens: Record<string, FeatureScreen> = {
  accounts,
  shifts,
  stations,
  admin,
  service: engagement,
  reserve: engagement,
  help: engagement,
  tables,
  menu: ordering,
  products: ordering,
  history: kitchen,
  kitchen,
  report: billing,
};
const actionOwners = [ordering, tables, kitchen, billing];
const entries = () => navigationEntries(staff, token);
const login = () => renderLogin(refresh);

function render() {
  renderNavigation(staff, token, page);
  const screen = screens[page];
  if (!screen) return;
  void Promise.resolve(screen.render(page)).catch((error) => notice(message(error)));
}

let pointerActive = false;
document.addEventListener("pointerdown", () => {
  pointerActive = true;
});
for (const eventName of ["pointerup", "pointercancel"] as const) {
  document.addEventListener(eventName, () => {
    pointerActive = false;
  });
}

async function refresh(fromPoll = false) {
  if (staff) {
    const identity = await api<{ staff: { display_name: string }; permissions: string[] }>("/api/staff/auth/me");
    auth.permissions = identity.permissions;
    auth.name = identity.staff.display_name;
    if (!entries().some(([id]) => id === page)) page = entries()[0]?.[0] || "tables";
  }
  if (staff || token) {
    try {
      Object.assign(
        data,
        staff ? await api<Dashboard>("/api/staff/dashboard") : await api<Menu>("/api/menu"),
      );
    } catch (err) {
      if (!staff && message(err).startsWith("Phiên bàn đã đóng")) {
        page = "receipt";
        $("title").textContent = "Sau bữa ăn";
        $("subtitle").textContent = "Biên nhận và đánh giá tại bàn";
        $("context").textContent = "Khách tại bàn";
        setHtmlIfChangedNavEmpty();
        notice("Phiên bàn đã đóng hoặc mã bàn hết hiệu lực.");
        if ($<HTMLDialogElement>("modal").open) $<HTMLDialogElement>("modal").close();
        await engagement.render("receipt");
        return;
      }
      throw err;
    }
  }
  if (fromPoll && (isActionBusy() || pointerActive || $<HTMLDialogElement>("modal").open)) return;
  $("context").textContent = staff ? auth.name : token ? "Bàn " + data.table : "Lễ tân";
  $("title").textContent = staff ? "Điều hành quán" : token ? "Thực đơn tại bàn" : "Đặt bàn";
  $("subtitle").textContent = staff
    ? "Bàn ăn, bếp và thu ngân"
    : token
      ? "Chọn món nướng và theo dõi từng lần gọi."
      : "Giữ chỗ cho bữa nướng của bạn.";
  render();
}

function setHtmlIfChangedNavEmpty() {
  renderNavigation(false, "", "");
}

async function action(a: string, v: string) {
  if (a === "logout") {
    await logout();
    return;
  }
  if (a === "page") {
    page = v;
    notice("");
    setViewText("Đang tải…");
    await refresh();
    return;
  }
  if (a === "print") {
    window.print();
    return;
  }
  for (const feature of actionOwners) {
    if (feature.handleAction && (await feature.handleAction(a, v))) return;
  }
}

document.addEventListener("click", (e) => {
  const b =
    e.target instanceof Element
      ? e.target.closest<HTMLButtonElement>("[data-act]")
      : null;
  if (!b?.dataset.act) return;
  void runWithDisabledButton(b, () => action(b.dataset.act!, b.dataset.v || ""));
});

async function start() {
  if (fixedTable && !token && !staff) {
    await enterTable(fixedTable);
    return;
  }
  if (staff && !auth.key) {
    login();
    return;
  }
  try {
    await refresh();
  } catch (e) {
    if (staff) {
      auth.key = "";
      login();
    }
    notice(message(e));
  }
}

$("close-modal").addEventListener("click", () =>
  $<HTMLDialogElement>("modal").close(),
);
window.addEventListener("hashchange", () => location.reload());
start();
startBackgroundPoll(
  4000,
  () => ["kitchen", "history", "tables"].includes(page) && (!staff || Boolean(auth.key)) && !pointerActive,
  () => refresh(true),
);
