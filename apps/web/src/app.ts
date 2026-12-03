import qrcode from "qrcode-generator";
import { admin } from "./admin";
import { engagement } from "./engagement";
import {
  element as $,
  staff,
  token,
  fixedTable,
  auth,
  api,
  esc,
  money,
  message,
  notice,
} from "./shared";
import type { Dashboard, Menu, Ticket, CashReceipt, Totals } from "./types";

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
const data: Dashboard & { table: string } = {
  table: "",
  menu: [],
  tickets: [],
  tables: [],
  report: {
    total: 0,
    receipt_count: 0,
    discount: 0,
    points_earned: 0,
    top_items: [],
  },
};
let page = staff ? "tables" : token ? "menu" : "reserve",
  category = "Tất cả",
  working = false;
const storage = "cart-" + token;
let draft: { items: Record<string, number>; note: string; key: string } =
  JSON.parse(
    sessionStorage.getItem(storage) || '{"items":{},"note":"","key":""}',
  );
function save() {
  sessionStorage.setItem(storage, JSON.stringify(draft));
}
const btn = (
  label: string,
  act: string,
  value: string = "",
  cls = "secondary",
) =>
  '<button class="' +
  cls +
  '" data-act="' +
  act +
  '" data-v="' +
  esc(value) +
  '">' +
  esc(label) +
  "</button>";
function modal(html: string) {
  $("sheet").innerHTML = html;
  if (!$<HTMLDialogElement>("modal").open)
    $<HTMLDialogElement>("modal").showModal();
}
function login() {
  $("title").textContent = "Điều hành quán";
  $("subtitle").textContent = "Bàn ăn, bếp và thu ngân";
  $("nav").innerHTML = "";
  $("view").innerHTML =
    '<form id="login" class="panel"><label for="pin">Mã nhân viên</label><input id="pin" type="password" required autocomplete="current-password"><p></p><button>Vào ca</button></form>';
  $("login").onsubmit = async (e) => {
    e.preventDefault();
    auth.key = $<HTMLInputElement>("pin").value;
    try {
      await refresh();
      sessionStorage.setItem("staffKey", auth.key);
      notice("");
    } catch (err) {
      auth.key = "";
      notice(message(err));
    }
  };
}
function entries() {
  if (staff)
    return [
      ["tables", "Sơ đồ bàn"],
      ["kitchen", "Bếp"],
      ["service", "Lễ tân"],
      ["products", "Thực đơn"],
      ["report", "Thu ngân"],
      ["admin", "Quản trị"],
    ];
  return token
    ? [
        ["menu", "Chọn món"],
        ["history", "Món đã gọi"],
        ["help", "Gọi nhân viên"],
      ]
    : [["reserve", "Đặt bàn"]];
}
function nav() {
  $("nav").innerHTML =
    entries()
      .map(([id, label]) =>
        btn(label, "page", id, "tab " + (page === id ? "active" : "")),
      )
      .join("") + (staff ? btn("Kết ca trên máy", "logout") : "");
}
function cartTotal() {
  return Object.entries(draft.items).reduce(
    (sum, [id, n]) =>
      sum + (data.menu.find((p) => p.id === id)?.price || 0) * n,
    0,
  );
}
function render() {
  nav();
  if (page === "admin") {
    admin.render().catch((e) => notice(message(e)));
    return;
  }
  if (["service", "reserve", "help"].includes(page)) {
    engagement.render(page).catch((e) => notice(message(e)));
    return;
  }
  if (page === "tables") {
    $("view").innerHTML =
      '<div class="grid tables">' +
      data.tables
        .map(
          (t) =>
            '<div class="card"><h3>Bàn ' +
            esc(t.id) +
            '</h3><p><span class="pill ' +
            (t.session_id ? "" : "warn") +
            '">' +
            (t.session_id ? "Đang dùng" : "Bàn trống") +
            '</span></p><div class="actions">' +
            (t.session_id
              ? btn("Mã QR", "qr", t.id) + btn("Tính tiền", "bill", t.id)
              : btn("Mở bàn", "open", t.id)) +
            "</div></div>",
        )
        .join("") +
      "</div>";
  } else if (page === "menu" || page === "products") {
    const guest = page === "menu";
    const cats = ["Tất cả", ...new Set(data.menu.map((p) => p.category))];
    const count = Object.values(draft.items).reduce((a, b) => a + b, 0);
    $("view").innerHTML =
      '<div class="filters">' +
      cats
        .map((c) =>
          btn(c, "category", c, "tab " + (category === c ? "active" : "")),
        )
        .join("") +
      '</div><div class="grid">' +
      data.menu
        .filter((p) => category === "Tất cả" || p.category === category)
        .map(
          (p) =>
            '<article class="card"><small>' +
            esc(p.category) +
            "</small><h3>" +
            esc(p.name) +
            '</h3><p class="muted">' +
            esc(p.description) +
            '</p><div class="actionline"><span class="price">' +
            (p.included ? "Trong gói" : money(p.price)) +
            "</span><div>" +
            (guest
              ? (draft.items[p.id]
                  ? btn("−", "minus", p.id) + " " + draft.items[p.id] + " "
                  : "") +
                (p.available ? btn("+ Thêm", "plus", p.id) : "Hết món")
              : btn(
                  p.available ? "Đánh dấu hết" : "Mở bán lại",
                  "available",
                  p.id,
                )) +
            "</div></div></article>",
        )
        .join("") +
      "</div>" +
      (guest && count
        ? btn(
            "Xem giỏ · " + count + " phần · " + money(cartTotal()),
            "cart",
            "",
            "cartbar",
          )
        : "");
  } else if (page === "history" || page === "kitchen") {
    $("view").innerHTML =
      data.tickets
        .filter((t) => !staff || t.print_state)
        .map(
          (t) =>
            '<article class="panel"><div class="actionline"><h3>' +
            (staff
              ? "Bàn " + esc(t.table_id)
              : "Lần gọi " + esc(t.id.slice(-5))) +
            '</h3><span class="pill">' +
            statuses[t.status] +
            "</span></div><small>" +
            new Date(t.created_at).toLocaleTimeString("vi-VN") +
            " · #" +
            esc(t.id.slice(-5)) +
            "</small>" +
            itemLines(t) +
            (t.note
              ? '<p class="kitchen">Ghi chú: ' + esc(t.note) + "</p>"
              : "") +
            (staff
              ? '<div class="actions"><small>' +
                (t.print_state ? prints[t.print_state] : "") +
                "</small>" +
                btn("Phiếu bếp", "ticket", t.id) +
                (t.status !== "served"
                  ? btn(
                      {
                        received: "Bắt đầu làm",
                        cooking: "Báo món sẵn sàng",
                        ready: "Đã phục vụ",
                      }[t.status],
                      "advance",
                      t.id,
                      "hot",
                    )
                  : "") +
                "</div>"
              : "") +
            "</article>",
        )
        .join("") || "<p>Chưa có lượt gọi món.</p>";
    if (!staff && data.tickets.length) {
      const sum = data.tickets
        .flatMap((t) => t.items)
        .reduce((a, i) => a + i.price * i.qty, 0);
      $("view").insertAdjacentHTML(
        "afterbegin",
        '<div class="panel actionline"><b>Tạm tính cả bàn</b><b>' +
          money(sum) +
          "</b></div>",
      );
    }
  } else if (page === "report") {
    const r = data.report;
    $("view").innerHTML =
      '<div class="grid">' +
      [
        ["Tiền đã thu", money(r.total)],
        ["Hóa đơn", r.receipt_count],
        ["Giảm giá", money(r.discount)],
        ["Điểm đã cộng", r.points_earned],
      ]
        .map(
          ([k, v]) =>
            '<div class="card"><small>' +
            k +
            "</small><h2>" +
            v +
            "</h2></div>",
        )
        .join("") +
      '</div><h2 class="sectiontitle">Món đã thanh toán</h2><div class="panel">' +
      (r.top_items
        .map(
          (i) =>
            '<div class="actionline line"><b>' +
            esc(i.name) +
            "</b><span>" +
            i.qty +
            " phần · " +
            money(i.amount) +
            "</span></div>",
        )
        .join("") || "Chưa có hóa đơn.") +
      '</div><label for="memberLookup">Tra điểm hội viên</label><input id="memberLookup" maxlength="32"><p>' +
      btn("Tra điểm", "lookup") +
      "</p>";
  }
}
function itemLines(t: Ticket) {
  return t.items
    .map(
      (i) =>
        '<div class="actionline line"><span>' +
        esc(i.name) +
        "</span><b>× " +
        i.qty +
        "</b></div>",
    )
    .join("");
}
async function refresh() {
  if (staff || token) {
    try {
      Object.assign(
        data,
        staff
          ? await api<Dashboard>("/api/staff/dashboard")
          : await api<Menu>("/api/menu"),
      );
    } catch (err) {
      if (!staff && message(err).startsWith("Phiên bàn đã đóng")) {
        page = "receipt";
        $("title").textContent = "Sau bữa ăn";
        $("subtitle").textContent = "Biên nhận và đánh giá tại bàn";
        $("context").textContent = "Khách tại bàn";
        $("nav").innerHTML = "";
        notice("Phiên bàn đã đóng hoặc mã bàn hết hiệu lực.");
        if ($<HTMLDialogElement>("modal").open)
          $<HTMLDialogElement>("modal").close();
        await engagement.render("receipt");
        return;
      }
      throw err;
    }
  }
  $("context").textContent = staff
    ? "Nhân viên"
    : token
      ? "Bàn " + data.table
      : "Lễ tân";
  $("title").textContent = staff
    ? "Điều hành quán"
    : token
      ? "Thực đơn tại bàn"
      : "Đặt bàn";
  $("subtitle").textContent = staff
    ? "Bàn ăn, bếp và thu ngân"
    : token
      ? "Chọn món nướng và theo dõi từng lần gọi."
      : "Giữ chỗ cho bữa nướng của bạn.";
  render();
}
async function action(a: string, v: string) {
  const t = data?.tables?.find((i) => i.id === v),
    ticket = data?.tickets?.find((i) => i.id === v);
  if (a === "logout") {
    sessionStorage.removeItem("staffKey");
    location.reload();
    return;
  }
  if (a === "page") {
    page = v;
    notice("");
    await refresh();
    return;
  }
  if (a === "category") {
    category = v;
    render();
    return;
  }
  if (a === "plus" || a === "minus") {
    draft.items[v] = Math.min(
      30,
      Math.max(0, (draft.items[v] || 0) + (a === "plus" ? 1 : -1)),
    );
    if (!draft.items[v]) delete draft.items[v];
    draft.key = "";
    save();
    render();
    return;
  }
  if (a === "cart") {
    modal(
      "<h2>Giỏ món</h2>" +
        Object.entries(draft.items)
          .map(
            ([id, n]) =>
              '<div class="line">' +
              esc(data.menu.find((p) => p.id === id)?.name) +
              " × " +
              n +
              "</div>",
          )
          .join("") +
        '<label for="note">Ghi chú cho bếp</label><textarea id="note" maxlength="250">' +
        esc(draft.note) +
        "</textarea><p><b>" +
        money(cartTotal()) +
        "</b></p>" +
        btn("Gửi bếp", "submit", "", "hot"),
    );
    return;
  }
  if (a === "submit") {
    if (draft.note !== $<HTMLTextAreaElement>("note").value) {
      draft.key = "";
      draft.note = $<HTMLTextAreaElement>("note").value;
    }
    if (!draft.key)
      draft.key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
    const prices = Object.fromEntries(data.menu.map((p) => [p.id, p.price]));
    save();
    await api("/api/order", { ...draft, prices });
    draft = { items: {}, note: "", key: "" };
    save();
    $<HTMLDialogElement>("modal").close();
    page = "history";
    notice("Bếp đã nhận lượt gọi món.");
    await refresh();
    return;
  }
  if (a === "open") {
    modal(
      "<h2>Mở bàn " +
        esc(v) +
        "</h2><p>" +
        btn("Gọi món lẻ", "starttable", v) +
        '</p><label for="guests">Buffet · 299.000 đ/suất</label><p>Gồm ba chỉ bò, ba chỉ heo, cơm trộn và canh kim chi. Món ngoài gói tính riêng.</p><input id="guests" type="number" min="1" max="30" value="2"><p>' +
        btn("Mở gói buffet", "startbuffet", v) +
        "</p>",
    );
    return;
  }
  if (a === "starttable" || a === "startbuffet") {
    await api("/api/staff/open", {
      table: v,
      guests:
        a === "startbuffet" ? Number($<HTMLInputElement>("guests").value) : 0,
    });
    await refresh();
    await action("qr", v);
    return;
  }
  if (a === "fixedqr") {
    const url = location.origin + "/#table=" + encodeURIComponent(v),
      qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    modal(
      "<h2>Bếp Than · Bàn " +
        esc(v) +
        '</h2><p>Quét mã và nhập mã vào bàn do nhân viên cung cấp.</p><div class="qr">' +
        qr.createSvgTag(5, 20) +
        "</div>" +
        btn("In QR cố định", "print", "", "noprint"),
    );
    return;
  }
  if (a === "qr") {
    if (!t?.token) throw new Error("Phiên bàn đã thay đổi. Tải lại sơ đồ bàn.");
    const url = location.origin + "/#ban=" + t.token,
      qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    modal(
      "<h2>Bếp Than · Bàn " +
        esc(v) +
        '</h2><p>Quét để gọi món trong phiên này</p><div class="qr">' +
        qr.createSvgTag(5, 20) +
        '</div><div class="actions noprint"><a class="link" href="' +
        esc(url) +
        '" target="_blank" rel="noopener">Mở thực đơn</a>' +
        btn("In mã phiên", "print") +
        btn("QR cố định dán bàn", "fixedqr", v) +
        "<small>Mã vào bàn cho QR cố định: <b>" +
        esc(t.pin) +
        "</b></small>" +
        "</div>",
    );
    return;
  }
  if (a === "print") {
    window.print();
    return;
  }
  if (a === "ticket") {
    if (!ticket?.print_state) throw new Error("Thiếu phiếu bếp.");
    modal(
      "<h2>Phiếu bếp · " +
        esc(ticket.table_id) +
        "</h2><small>#" +
        esc(v) +
        "</small>" +
        itemLines(ticket) +
        '<p class="kitchen">' +
        esc(ticket.note) +
        '</p><div class="actions noprint">' +
        btn("In phiếu", "print") +
        (["pending", "uncertain", "spooled"].includes(ticket.print_state)
          ? btn("Đã kiểm tra phiếu giấy", "confirmprint", v)
          : "") +
        "</div>",
    );
    return;
  }
  if (a === "confirmprint") {
    await api("/api/staff/print-confirm", { id: v });
    $<HTMLDialogElement>("modal").close();
  }
  if (a === "advance") {
    if (!ticket || ticket.status === "served") return;
    await api("/api/staff/advance", {
      id: v,
      status: { received: "cooking", cooking: "ready", ready: "served" }[
        ticket.status
      ],
    });
  }
  if (a === "available") {
    const product = data.menu.find((p) => p.id === v);
    if (!product) throw new Error("Không tìm thấy món.");
    await api("/api/staff/availability", {
      id: v,
      available: !product.available,
    });
  }
  if (a === "bill") {
    if (!t?.session_id) throw new Error("Phiên bàn đã kết thúc.");
    const orders = data.tickets.filter(
      (i) => i.table_id === v && i.session_id === t.session_id,
    );
    const total = orders
      .flatMap((i) => i.items)
      .reduce((s, i) => s + i.price * i.qty, 0);
    modal(
      "<h2>Tính tiền · " +
        esc(v) +
        "</h2>" +
        orders.map(itemLines).join("") +
        (total
          ? "<p>Tiền món <b>" +
            money(total) +
            '</b></p><label for="member">Mã hội viên (tùy chọn)</label><input id="member" maxlength="32"><label for="voucher">Voucher (tùy chọn)</label><input id="voucher" maxlength="32"><p>' +
            btn("Xem tiền cần thu", "quote", t.session_id, "hot") +
            "</p>"
          : btn("Đóng bàn trống", "empty", t.session_id)),
    );
    return;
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
      "<h2>Xác nhận thu tiền mặt</h2><p>Tiền món " +
        money(r.subtotal) +
        "</p><p>Giảm " +
        money(r.discount) +
        "</p><h3>Cần thu " +
        money(r.total) +
        "</h3>" +
        btn(
          "Đã nhận đủ tiền mặt",
          "pay",
          JSON.stringify({ ...params, expected: r.total }),
          "hot",
        ),
    );
    return;
  }
  if (a === "pay") {
    const r = await api<CashReceipt>("/api/staff/checkout", JSON.parse(v));
    modal(
      "<h2>Đã thanh toán</h2><p>Phiếu " +
        esc(r.id) +
        "</p><p>Thực thu <b>" +
        money(r.total) +
        "</b></p><p>Điểm cộng: " +
        r.points_earned +
        "</p>",
    );
  }
  if (a === "lookup") {
    const r = await api<{ code: string; points: number }>(
      "/api/staff/balance?member=" +
        encodeURIComponent($<HTMLInputElement>("memberLookup").value),
    );
    modal("<h2>" + esc(r.code) + "</h2><p>" + r.points + " điểm</p>");
    return;
  }
  await refresh();
}
document.addEventListener("click", async (e) => {
  const b =
    e.target instanceof Element
      ? e.target.closest<HTMLButtonElement>("[data-act]")
      : null;
  if (!b?.dataset.act || working) return;
  working = true;
  b.disabled = true;
  try {
    await action(b.dataset.act, b.dataset.v || "");
  } catch (err) {
    if ($<HTMLDialogElement>("modal").open) {
      let n = $("sheet").querySelector("[role=alert]");
      if (!n) {
        n = document.createElement("p");
        n.setAttribute("role", "alert");
        $("sheet").append(n);
      }
      n.textContent = message(err);
    } else notice(message(err));
  } finally {
    working = false;
    b.disabled = false;
  }
});
async function start() {
  if (fixedTable && !token && !staff) {
    $("title").textContent = "Bàn " + fixedTable;
    $("subtitle").textContent =
      "Nhập mã nhân viên cung cấp cho lượt khách hiện tại.";
    $("view").innerHTML =
      '<form class="panel" id="pair"><label for="seatpin">Mã vào bàn</label><input id="seatpin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required><p></p><button>Vào thực đơn</button></form>';
    $("pair").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api<{ token: string }>("/api/join", {
          table: fixedTable,
          code: $<HTMLInputElement>("seatpin").value,
        });
        location.replace(location.pathname + "#ban=" + r.token);
      } catch (err) {
        notice(message(err));
      }
    };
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
setInterval(() => {
  if (
    !working &&
    !document.hidden &&
    !$<HTMLDialogElement>("modal").open &&
    ["kitchen", "history", "tables"].includes(page) &&
    (!staff || auth.key)
  )
    refresh().catch((e) => notice(message(e)));
}, 4000);
