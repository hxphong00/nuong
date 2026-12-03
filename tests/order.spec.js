const { test, expect } = require("@playwright/test");
test("Hai thiết bị cùng bàn, gọi món, bếp phục vụ và khách thanh toán tiền mặt", async ({
  page,
  browser,
}) => {
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên").fill("e2e-staff");
  await page.getByRole("button", { name: "Vào ca" }).click();
  const table = page.locator(".card").filter({ hasText: "Bàn B01" });
  await table.getByRole("button", { name: "Mở bàn" }).click();
  await page.getByRole("button", { name: "Gọi món lẻ" }).click();
  const url = await page
    .getByRole("link", { name: "Mở thực đơn" })
    .getAttribute("href");
  await expect(page.locator(".qr svg")).toBeVisible();
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await guest.goto(url);
  const food = guest.locator(".card").filter({ hasText: "Ba chỉ bò sốt lê" });
  for (let i = 0; i < 4; i++)
    await food.getByRole("button", { name: "+ Thêm", exact: true }).click();
  await guest.getByRole("button", { name: /Xem giỏ/ }).click();
  await guest.getByLabel("Ghi chú cho bếp").fill("Ít sốt");
  await guest.getByRole("button", { name: "Gửi bếp" }).click();
  await expect(guest.getByText("Đã gọi món", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Bếp", exact: true }).click();
  await expect(page.getByText("Ghi chú: Ít sốt")).toBeVisible();
  await page.getByRole("button", { name: "Phiếu bếp" }).click();
  await expect(page.locator("dialog")).toContainText("× 4");
  await page.getByRole("button", { name: "Đã kiểm tra phiếu giấy" }).click();
  for (const name of ["Bắt đầu làm", "Báo món sẵn sàng", "Đã phục vụ"])
    await page.getByRole("button", { name, exact: true }).click();
  await expect(guest.getByText("Đã phục vụ", { exact: true })).toBeVisible({
    timeout: 10000,
  });
  await page.getByRole("button", { name: "Sơ đồ bàn" }).click();
  await table.getByRole("button", { name: "Tính tiền" }).click();
  await page.getByLabel("Mã hội viên").fill("KH01");
  await page.getByLabel("Voucher").fill("NUONG50");
  await page.getByRole("button", { name: "Xem tiền cần thu" }).click();
  await expect(page.locator("dialog")).toContainText("306.000");
  await page.getByRole("button", { name: "Đã nhận đủ tiền mặt" }).click();
  await expect(page.locator("dialog")).toContainText("Điểm cộng: 30");
  await guest.reload();
  await expect(guest.getByRole("status")).toContainText("Phiên bàn đã đóng");
  await expect(
    guest.getByRole("heading", { name: "Biên nhận bàn B01" }),
  ).toBeVisible();
  await guest.getByLabel("Chấm điểm").selectOption("5");
  await guest.getByLabel("Góp ý riêng").fill("Nhân viên phục vụ nhanh");
  await guest.getByRole("button", { name: "Gửi đánh giá" }).click();
  await expect(guest.getByText(/Quán đã nhận đánh giá/)).toBeVisible();
  await guest.close();
});
test("Đọc QR cố định từ ảnh, vào bàn buffet, gọi hỗ trợ và lễ tân xử lý", async ({
  page,
  browser,
}) => {
  const jsQR = require("jsqr"),
    { PNG } = require("pngjs");
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên").fill("e2e-staff");
  await page.getByRole("button", { name: "Vào ca" }).click();
  await page
    .locator(".card")
    .filter({ hasText: "Bàn B02" })
    .getByRole("button", { name: "Mở bàn" })
    .click();
  await page.getByRole("button", { name: "Mở gói buffet" }).click();
  await page.locator("dialog").getByRole("button", { name: "QR cố định dán bàn", exact: true }).click();
  const image = PNG.sync.read(await page.locator(".qr svg").screenshot());
  const decoded = jsQR(
    new Uint8ClampedArray(image.data),
    image.width,
    image.height,
  );
  expect(decoded.data).toMatch(/#table=B02$/);
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await guest.goto(decoded.data);
  await expect(
    guest.locator(".card").filter({ hasText: "Ba chỉ bò sốt lê" }),
  ).toContainText("Trong gói");
  await guest
    .getByRole("button", { name: "Gọi nhân viên", exact: true })
    .click();
  await guest
    .locator("#view")
    .getByRole("button", { name: "Yêu cầu thanh toán" })
    .click();
  await expect(
    guest.getByRole("button", { name: /Yêu cầu thanh toán · Đã gửi/ }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Lễ tân" }).click();
  await page.getByRole("button", { name: "Đã xử lý" }).click();
  await expect(page.getByText("Chưa có yêu cầu cần xử lý.")).toBeVisible();
  await guest.close();
});
test("API bảo vệ quyền, giữ nguyên tạm tính và hoàn tác tiền xác nhận sai", async ({
  request,
}) => {
  const denied = await request.get("/api/staff/dashboard");
  expect(denied.status()).toBe(401);
  const malformed = await request.post("/api/order", {
    headers: { "Content-Type": "application/json" },
    data: "{invalid-json",
  });
  expect(malformed.status()).toBe(400);
  const headers = { Authorization: "Bearer e2e-staff" };
  expect(
    (
      await request.post("/api/staff/open", { headers, data: { table: "B03" } })
    ).ok(),
  ).toBeTruthy();
  const dashboard = await (
    await request.get("/api/staff/dashboard", { headers })
  ).json();
  const table = dashboard.tables.find((t) => t.id === "B03");
  const guest = { "X-Table-Token": table.token };
  const order = {
    items: { beef: 4 },
    prices: { beef: 89000 },
    note: "",
    key: "api-regression-0001",
  };
  const sent = await (
    await request.post("/api/order", { headers: guest, data: order })
  ).json();
  const retry = await (
    await request.post("/api/order", { headers: guest, data: order })
  ).json();
  expect(retry.id).toBe(sent.id);
  expect(
    (
      await request.post("/api/order", {
        headers: guest,
        data: { ...order, note: "Khác" },
      })
    ).status(),
  ).toBe(400);
  const params = {
    session: table.session_id,
    member: "API01",
    voucher: "NUONG50",
  };
  const quote = await (
    await request.post("/api/staff/quote", { headers, data: params })
  ).json();
  expect(quote.total).toBe(306000);
  expect(
    (await request.get("/api/menu", { headers: guest })).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post("/api/staff/checkout", {
        headers,
        data: { ...params, expected: 1 },
      })
    ).status(),
  ).toBe(400);
  expect(
    (await request.get("/api/menu", { headers: guest })).ok(),
  ).toBeTruthy();
  const paid = await (
    await request.post("/api/staff/checkout", {
      headers,
      data: { ...params, expected: 306000 },
    })
  ).json();
  expect(paid.points_earned).toBe(30);
  const replay = await (
    await request.post("/api/staff/checkout", {
      headers,
      data: { ...params, expected: 306000 },
    })
  ).json();
  expect(replay.id).toBe(paid.id);
  const receipt = await (
    await request.get("/api/engage/receipt", { headers: guest })
  ).json();
  expect(receipt.receipt.member).toBeUndefined();
  expect(receipt.receipt.voucher).toBeUndefined();
  expect((await request.get("/api/menu", { headers: guest })).status()).toBe(
    400,
  );
});
test("Quản trị qua HTTP lưu món và voucher, tìm phiếu đã thu", async ({
  request,
}) => {
  const headers = { Authorization: "Bearer e2e-staff" };
  const created = await request.post("/api/staff/admin/product/create", {
    headers,
    data: {
      name: "Nấm kiểm thử",
      category: "Rau",
      description: "Nấm mỡ",
      price: 39000,
      available: true,
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  const catalog = await (
    await request.get("/api/staff/admin/catalog", { headers })
  ).json();
  expect(catalog.products.find((p) => p.id === id).price).toBe(39000);
  expect(
    (
      await request.post("/api/staff/admin/voucher/create", {
        headers,
        data: {
          code: "E2E-SALE",
          discount: 10000,
          minimum: 100000,
          max_uses: 10,
          active: true,
        },
      })
    ).ok(),
  ).toBeTruthy();
  const history = await (
    await request.get("/api/staff/admin/receipts?q=B03", { headers })
  ).json();
  expect(history.receipts).toHaveLength(1);
  const receipt = await (
    await request.get("/api/staff/admin/receipt?id=" + history.receipts[0].id, {
      headers,
    })
  ).json();
  expect(receipt.receipt.total).toBe(306000);
});
test("DTO trả lỗi theo trường và route ngoài danh sách được từ chối", async ({
  request,
}) => {
  const headers = { Authorization: "Bearer e2e-staff" };
  const invalid = await request.post("/api/order", {
    data: {
      items: { beef: 1.5 },
      prices: { beef: 89000 },
      key: "dto-request-01",
      note: "",
    },
  });
  expect(invalid.status()).toBe(400);
  const result = await invalid.json();
  expect(result.error).toBeTruthy();
  expect(
    result.issues.some((issue) => issue.field === "items.beef"),
  ).toBeTruthy();
  const product = await request.post("/api/staff/admin/product/create", {
    headers,
    data: {
      name: "Nấm",
      category: "Rau",
      description: "",
      price: -1,
      available: true,
    },
  });
  expect(product.status()).toBe(400);
  expect(
    (await product.json()).issues.some((issue) => issue.field === "price"),
  ).toBeTruthy();
  expect((await request.get("/api/engage/queue")).status()).toBe(401);
  expect(
    (
      await request.post("/api/staff/unknown-action", { headers, data: {} })
    ).status(),
  ).toBe(404);
});

test("Quản lý tạo tài khoản, thu ngân đối soát ca và hoàn tiền", async ({ page, request, browser }) => {
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên", { exact: true }).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();
  await page.getByRole("button", {name: "Nhân viên", exact: true}).click();
  await page.getByLabel("Tên đăng nhập mới").fill("cashier-e2e");
  await page.getByLabel("Tên nhân viên", {exact: true}).fill("Thu ngân E2E");
  await page.getByLabel("Vai trò", {exact: true}).selectOption("cashier");
  await page.getByLabel("Mật khẩu ban đầu").fill("cashier-password");
  await page.getByRole("button", {name: "Tạo tài khoản nhân viên"}).click();
  await expect(page.getByRole("heading", {name: "Thu ngân E2E", exact: true})).toBeVisible();

  const cashier = await browser.newPage();
  await cashier.goto("/staff");
  await cashier.getByLabel("Tên đăng nhập", {exact: true}).fill("cashier-e2e");
  await cashier.getByLabel("Mật khẩu", {exact: true}).fill("cashier-password");
  await cashier.getByRole("button", {name: "Đăng nhập", exact: true}).click();
  await expect(cashier.getByRole("button", {name: "Ca và quỹ", exact: true})).toBeVisible();
  await expect(cashier.getByRole("button", {name: "Nhân viên", exact: true})).toHaveCount(0);
  await expect(cashier.getByRole("button", {name: "Mã QR", exact: true})).toHaveCount(0);
  await cashier.getByRole("button", {name: "Ca và quỹ", exact: true}).click();
  await cashier.getByLabel("Tiền đầu ca (đồng)").fill("100000");
  await cashier.getByRole("button", {name: "Mở ca làm việc", exact: true}).click();
  await expect(cashier.getByRole("heading", {name: "Ca đang mở", exact: true})).toBeVisible();
  await expect(cashier.getByRole("heading", {name: "Hoàn tiền phiếu thu", exact: true})).toHaveCount(0);
  await cashier.getByLabel("Số tiền quỹ (đồng)").fill("20000");
  await cashier.getByLabel("Lý do thu chi").fill("Bổ sung tiền lẻ");
  await cashier.getByRole("button", {name: "Ghi giao dịch quỹ"}).click();
  await expect(cashier.getByRole("status")).toContainText("Đã lưu thay đổi");

  const headers = {Authorization: "Bearer e2e-staff"};
  const history = await (await request.get("/api/staff/admin/receipts?q=B03", {headers})).json();
  await page.getByRole("button", {name: "Ca và quỹ", exact: true}).click();
  await page.getByLabel("Mã phiếu hoàn tiền").fill(history.receipts[0].id);
  await page.getByLabel("Số tiền hoàn (đồng)").fill("10000");
  await page.getByLabel("Lý do hoàn tiền").fill("Điều chỉnh dịch vụ");
  await page.getByLabel("Người yêu cầu hoàn").fill("Thu ngân E2E");
  await page.getByLabel("Đã kiểm tra phiếu và phê duyệt trả tiền cho khách").check();
  await page.getByRole("button", {name: "Xác nhận hoàn tiền"}).click();
  await expect(page.getByRole("status")).toContainText("Đã ghi nhận hoàn tiền");
  await expect(page.locator(".card").filter({hasText: "Quỹ dự kiến"})).toContainText("110.000");

  await cashier.getByRole("button", {name: "Ca và quỹ", exact: true}).click();
  await cashier.getByLabel("Tiền kiểm đếm thực tế (đồng)").fill("110000");
  await cashier.getByLabel("Tôi đã đối soát và xác nhận đóng ca").check();
  await cashier.getByRole("button", {name: "Xác nhận đóng ca"}).click();
  await expect(cashier.getByRole("heading", {name: "Ca đã đóng", exact: true})).toBeVisible();
  await cashier.getByRole("button", {name: "Kết ca trên máy", exact: true}).click();
  await expect(cashier.getByRole("button", {name: "Đăng nhập", exact: true})).toBeVisible();
  await cashier.close();
});

test("Phân trạm bếp tự động và cập nhật từng phiếu qua màn hình", async ({page, request}) => {
  const headers = {Authorization: "Bearer e2e-staff"};
  const opened = await request.post("/api/staff/open", {headers, data: {table: "B04"}});
  expect(opened.ok()).toBeTruthy();
  const dashboard = await (await request.get("/api/staff/dashboard", {headers})).json();
  const table = dashboard.tables.find(t => t.id === "B04");
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();
  await page.getByRole("button", {name: "Trạm bếp", exact: true}).click();
  await page.getByLabel("Lọc trạm bếp").selectOption("grill");
  await page.getByRole("button", {name: "Xem phiếu trạm", exact: true}).click();
  const sent = await request.post("/api/order", {headers: {"X-Table-Token": table.token}, data: {
    items: {beef: 1}, prices: {beef: 89000}, note: "Phiếu trạm E2E", key: "station-ui-e2e-01",
  }});
  expect(sent.ok()).toBeTruthy();
  const ticket = page.locator("article").filter({hasText: "Ghi chú: Phiếu trạm E2E"});
  await expect(ticket).toContainText("Ba chỉ bò sốt lê × 1", {timeout: 10000});
  for (const name of ["Bắt đầu làm", "Báo món sẵn sàng", "Đã phục vụ"])
    await ticket.getByRole("button", {name, exact: true}).click();
  await expect(ticket).toContainText("Đã phục vụ");
  await page.getByLabel("Món cần phân công").selectOption("beef");
  await expect(page.getByText("Trạm hiện tại: Trạm thịt nướng", {exact: true})).toBeVisible();
  await page.getByLabel("Trạm nhận món").selectOption("hot");
  await page.getByRole("button", {name: "Lưu phân công", exact: true}).click();
  expect(await (await request.get("/api/staff/stations/product/beef", {headers})).json()).toEqual({stationId: "hot"});
});

test("Khách quét QR bàn trống vào gọi món ngay, hai thiết bị dùng chung bàn", async ({page, browser}) => {
  const jsQR = require("jsqr"), {PNG} = require("pngjs");
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();
  const table = page.locator(".card").filter({has: page.getByRole("heading", {name: "Bàn B06", exact: true})});
  await expect(table).toContainText("Bàn trống");
  await table.getByRole("button", {name: "QR cố định dán bàn", exact: true}).click();
  await expect(page.getByRole("button", {name: "In QR dán bàn", exact: true})).toBeVisible();
  const qr = PNG.sync.read(await page.locator(".qr svg").screenshot());
  const decoded = jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height);
  expect(decoded.data).toMatch(/#table=B06$/);
  const first = await browser.newPage({viewport: {width: 390, height: 844}});
  const second = await browser.newPage({viewport: {width: 390, height: 844}});
  for (const guest of [first, second]) {
    await guest.goto(decoded.data);
    await expect(guest.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
    await expect(guest.getByLabel("Mã vào bàn")).toHaveCount(0);
    await expect(guest.getByRole("button", {name: "Đăng nhập", exact: true})).toHaveCount(0);
    await guest.locator(".card").filter({hasText: "Ba chỉ bò sốt lê"}).getByRole("button", {name: "+ Thêm", exact: true}).click();
    await guest.getByRole("button", {name: /Xem giỏ/}).click();
    await guest.getByLabel("Ghi chú cho bếp").fill(guest === first ? "QR bàn trống thiết bị 1" : "QR bàn trống thiết bị 2");
    await guest.getByRole("button", {name: "Gửi bếp", exact: true}).click();
    if (guest === second) {
      await expect(guest.getByRole("heading", {name: "Món này vừa được gọi", exact: true})).toBeVisible();
      await guest.getByRole("button", {name: "Vẫn gọi thêm", exact: true}).click();
    }
    await expect(guest.getByRole("status")).toContainText("Bếp đã nhận");
  }
  expect(new URL(first.url()).hash).toBe(new URL(second.url()).hash);
  await first.reload();
  await first.getByRole("button", {name: "Món đã gọi", exact: true}).click();
  await expect(first.getByText("Ghi chú: QR bàn trống thiết bị 1", {exact: true})).toBeVisible();
  await expect(first.getByText("Ghi chú: QR bàn trống thiết bị 2", {exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Đóng", exact: true}).click();
  await page.getByRole("button", {name: "Sơ đồ bàn", exact: true}).click();
  await expect(table).toContainText("Đang dùng");
  await page.getByRole("button", {name: "Bếp", exact: true}).click();
  await expect(page.getByText("Ghi chú: QR bàn trống thiết bị 1", {exact: true})).toBeVisible();
  await expect(page.getByText("Ghi chú: QR bàn trống thiết bị 2", {exact: true})).toBeVisible();
  await first.close();
  await second.close();
});

test("QR bàn báo lỗi kết nối và cho khách thử lại mà không nhập PIN", async ({page}) => {
  let attempts = 0;
  await page.route("**/api/table/enter", async route => {
    attempts++;
    await route.fulfill({status: 503, contentType: "application/json", body: JSON.stringify({message: "Kết nối tạm gián đoạn"})});
  });
  await page.goto("/#table=B07");
  await expect(page.getByRole("status")).toContainText("Kết nối tạm gián đoạn");
  await page.getByRole("button", {name: "Thử mở lại thực đơn", exact: true}).click();
  await expect(page.getByRole("button", {name: "Thử mở lại thực đơn", exact: true})).toBeVisible();
  expect(attempts).toBe(2);
  await expect(page.getByLabel("Mã vào bàn")).toHaveCount(0);
});

test("In QR dùng địa chỉ LAN đã cấu hình dù quầy mở qua localhost", async ({page}) => {
  const jsQR = require("jsqr"), {PNG} = require("pngjs");
  const guestOrigin = "http://10.10.10.48:8077";
  await page.route("**/api/staff/dashboard", async route => {
    const response = await route.fetch();
    const dashboard = await response.json();
    await route.fulfill({response, json: {...dashboard, guest_url: guestOrigin}});
  });
  const readQr = async () => {
    const qr = PNG.sync.read(await page.locator(".qr svg").screenshot());
    return jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height).data;
  };
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();
  const table = page.locator(".card").filter({has: page.getByRole("heading", {name: "Bàn B08", exact: true})});
  await table.getByRole("button", {name: "QR cố định dán bàn", exact: true}).click();
  expect(await readQr()).toBe(guestOrigin + "/#table=B08");
  await expect(page.locator("dialog .qr-address")).toContainText(guestOrigin + "/#table=B08");
  await expect(page.getByRole("link", {name: "Mở thực đơn bàn này", exact: true})).toHaveAttribute("href", guestOrigin + "/#table=B08");
  await expect(page.locator("dialog")).not.toContainText("Mở quầy bằng địa chỉ mạng");
  await page.getByRole("button", {name: "Đóng", exact: true}).click();
  await table.getByRole("button", {name: "Mở bàn", exact: true}).click();
  await page.getByRole("button", {name: "Gọi món lẻ", exact: true}).click();
  const link = page.getByRole("link", {name: "Mở thực đơn", exact: true});
  await expect(link).toHaveAttribute("href", /^http:\/\/10\.10\.10\.48:8077\/#ban=.+/);
  expect(await readQr()).toBe(await link.getAttribute("href"));
  await expect(page.locator("dialog .qr-address")).toContainText(guestOrigin + "/#ban=");
});


test("Gọi lại trong một phút cần xác nhận, cập nhật món từ thiết bị khác và retry không tạo trùng", async ({page, browser, request}) => {
  await page.goto("/#table=B09");
  await expect(page.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
  const other = await browser.newPage();
  await other.goto("/#table=B09");
  await expect(other.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
  const token = new URLSearchParams(new URL(page.url()).hash.slice(1)).get("ban");
  const countOrders = async () => (await (await request.get("/api/menu", {headers: {"X-Table-Token": token}})).json()).tickets.length;
  const draft = async (guest, note) => {
    await guest.getByRole("button", {name: "Chọn món", exact: true}).click();
    await guest.locator(".card").filter({hasText: "Ba chỉ bò sốt lê"}).getByRole("button", {name: "+ Thêm", exact: true}).click();
    await guest.getByRole("button", {name: /Xem giỏ/}).click();
    await guest.getByLabel("Ghi chú cho bếp").fill(note);
    await guest.getByRole("button", {name: "Gửi bếp", exact: true}).click();
  };
  const warning = guest => guest.getByRole("heading", {name: "Món này vừa được gọi", exact: true});
  await draft(page, "Lần đầu");
  await expect(page.getByRole("status")).toContainText("Bếp đã nhận");
  await expect(warning(page)).toHaveCount(0);
  expect(await countOrders()).toBe(1);

  await draft(other, "Giữ nguyên ghi chú khi quay lại giỏ");
  await expect(warning(other)).toBeVisible();
  await expect(other.locator("dialog")).toContainText(/Ba chỉ bò sốt lê × 1 · cách đây \d+ giây/);
  await other.getByRole("button", {name: "Quay lại giỏ", exact: true}).click();
  await expect(other.getByLabel("Ghi chú cho bếp")).toHaveValue("Giữ nguyên ghi chú khi quay lại giỏ");
  await expect(other.locator("dialog")).toContainText("Ba chỉ bò sốt lê × 1");
  expect(await countOrders()).toBe(1);
  await other.getByRole("button", {name: "Gửi bếp", exact: true}).click();
  await expect(warning(other)).toBeVisible();

  await draft(page, "Thiết bị đầu gọi thêm");
  await expect(warning(page)).toBeVisible();
  await page.getByRole("button", {name: "Vẫn gọi thêm", exact: true}).click();
  await expect(page.getByRole("status")).toContainText("Bếp đã nhận");
  expect(await countOrders()).toBe(2);

  await other.getByRole("button", {name: "Vẫn gọi thêm", exact: true}).click();
  await expect(other.locator("dialog .line")).toHaveCount(2);
  expect(await countOrders()).toBe(2);
  let loseResponse = true;
  const submitted = [];
  await other.route("**/api/order", async route => {
    submitted.push(route.request().postDataJSON());
    if (loseResponse) {
      loseResponse = false;
      const response = await route.fetch();
      expect(response.ok()).toBeTruthy();
      await route.abort("failed");
    } else await route.continue();
  });
  await other.getByRole("button", {name: "Vẫn gọi thêm", exact: true}).click();
  await expect(other.locator("dialog [role=alert]")).toBeVisible();
  expect(await countOrders()).toBe(3);
  await other.getByRole("button", {name: "Vẫn gọi thêm", exact: true}).click();
  await expect(other.getByRole("status")).toContainText("Bếp đã nhận");
  expect(submitted).toHaveLength(2);
  expect(submitted[1]).toEqual(submitted[0]);
  expect(await countOrders()).toBe(3);
  await other.close();
});


test("Ảnh món tải được và có ghi nguồn, giỏ gọi lại được sau giá thay đổi", async ({page, request}) => {
  await page.goto("/#table=B10");
  await expect(page.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
  const images = page.locator(".menu-image img");
  await expect(images).toHaveCount(6);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBeTruthy();
    await expect(image).toHaveAttribute("alt", /Ảnh minh họa/);
  }
  await expect(page.locator(".menu-image").first().getByRole("link", {name: "Nguồn ảnh", exact: true})).toHaveAttribute("href", /commons.wikimedia.org/);
  const food = page.locator(".card").filter({hasText: "Ba chỉ bò sốt lê"});
  await food.getByRole("button", {name: "+ Thêm", exact: true}).click();
  await page.getByRole("button", {name: /Xem giỏ/}).click();
  await page.getByLabel("Ghi chú cho bếp").fill("Giữ giỏ khi giá thay đổi");
  const headers = {Authorization: "Bearer e2e-staff"};
  const catalog = await (await request.get("/api/staff/admin/catalog", {headers})).json();
  const beef = catalog.products.find(product => product.id === "beef");
  const update = async price => {
    const response = await request.post("/api/staff/admin/product/update", {headers, data: {...beef, price, available: Boolean(beef.available)}});
    expect(response.ok()).toBeTruthy();
  };
  const bodies = [];
  page.on("request", outgoing => { if (outgoing.url().endsWith("/api/order")) bodies.push(outgoing.postDataJSON()); });
  try {
    await update(beef.price + 1000);
    await page.getByRole("button", {name: "Gửi bếp", exact: true}).click();
    await expect(page.locator("dialog [role=alert]")).toBeVisible();
    await page.getByRole("button", {name: "Đóng", exact: true}).click();
    await page.getByRole("button", {name: "Chọn món", exact: true}).click();
    await page.getByRole("button", {name: /Xem giỏ/}).click();
    await expect(page.getByLabel("Ghi chú cho bếp")).toHaveValue("Giữ giỏ khi giá thay đổi");
    await page.getByRole("button", {name: "Gửi bếp", exact: true}).click();
    await expect(page.getByRole("status")).toContainText("Bếp đã nhận");
    expect(bodies).toHaveLength(2);
    expect(bodies[1].key).not.toBe(bodies[0].key);
    expect(bodies[1].prices.beef).toBe(beef.price + 1000);
  } finally { await update(beef.price); }
});

test("Quản trị thêm món kèm nhóm mới, lọc nhóm, đóng mở món và khách đặt theo nhóm mới", async ({page, browser, request}) => {
  const headers = {Authorization: "Bearer e2e-staff"};
  const teaCatalog = await (await request.get("/api/staff/admin/catalog", {headers})).json();
  const tea = teaCatalog.products.find(p => p.id === "tea");
  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();

  await page.getByRole("button", {name: "Quản trị", exact: true}).click();
  await page.getByRole("button", {name: "Thêm món", exact: true}).click();
  await expect(page.locator("#admin-categories option")).not.toHaveCount(0);
  await page.getByLabel("Tên món", {exact: true}).fill("Lẩu kim chi hải sản");
  await page.getByLabel("Nhóm món", {exact: true}).fill("Nước lẩu");
  await page.getByLabel("Mô tả", {exact: true}).fill("Nước dùng chua cay, tôm mực");
  await page.getByLabel("Giá một phần (đồng)", {exact: true}).fill("189000");
  await page.getByRole("button", {name: "Lưu thay đổi", exact: true}).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu thay đổi.");

  await page.locator(".filters.admin-cat-filter").getByRole("button", {name: "Nước lẩu", exact: true}).click();
  const createdCard = page.locator(".card").filter({hasText: "Lẩu kim chi hải sản"});
  await expect(createdCard).toBeVisible();
  await createdCard.getByRole("button", {name: "Chỉnh sửa", exact: true}).click();
  await page.getByLabel("Giá một phần (đồng)", {exact: true}).fill("195000");
  await page.getByRole("button", {name: "Lưu thay đổi", exact: true}).click();
  await expect(page.locator(".card").filter({hasText: "Lẩu kim chi hải sản"})).toContainText("195.000");

  await page.getByRole("button", {name: "Thực đơn", exact: true}).click();
  const staffTeaCard = page.locator(".card").filter({hasText: "Trà lúa mạch"});
  await staffTeaCard.getByRole("button", {name: "Đánh dấu hết", exact: true}).click();
  await expect(staffTeaCard.getByRole("button", {name: "Mở bán lại", exact: true})).toBeVisible();

  const guest = await browser.newPage({viewport: {width: 390, height: 844}});
  try {
    await guest.goto("/#table=B11");
    await expect(guest.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
    await expect(guest.locator(".card").filter({hasText: "Trà lúa mạch"})).toContainText("Hết món");

    await staffTeaCard.getByRole("button", {name: "Mở bán lại", exact: true}).click();
    await expect(staffTeaCard.getByRole("button", {name: "Đánh dấu hết", exact: true})).toBeVisible();
    await guest.reload();
    await expect(guest.locator(".card").filter({hasText: "Trà lúa mạch"}).getByRole("button", {name: "+ Thêm", exact: true})).toBeVisible();

    await guest.locator(".filters").getByRole("button", {name: "Nước lẩu", exact: true}).click();
    await expect(guest.locator(".card")).toHaveCount(1);
    const hotpotCard = guest.locator(".card").filter({hasText: "Lẩu kim chi hải sản"});
    await hotpotCard.getByRole("button", {name: "+ Thêm", exact: true}).click();
    await expect(guest.getByRole("button", {name: /Xem giỏ · 1 phần · 195\.000/})).toBeVisible();

    await guest.getByRole("button", {name: /Xem giỏ/}).click();
    await guest.locator("dialog").getByRole("button", {name: "Tăng số lượng Lẩu kim chi hải sản", exact: true}).click();
    await expect(guest.locator("dialog")).toContainText("390.000");
    await guest.getByLabel("Ghi chú cho bếp", {exact: true}).fill("Ít cay cho bàn B11");
    await guest.getByRole("button", {name: "Gửi bếp", exact: true}).click();
    await expect(guest.getByRole("status")).toContainText("Bếp đã nhận");
    await expect(guest.locator("#view").getByText("Lẩu kim chi hải sản", {exact: true})).toBeVisible();
  } finally {
    await request.post("/api/staff/availability", {headers, data: {id: tea.id, available: true}});
    await guest.close();
  }
});

test("Đặt bàn trực tuyến, lễ tân xác nhận/hủy và hoàn tất yêu cầu hỗ trợ", async ({page, browser}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto("/");
  await page.getByLabel("Tên người đặt", {exact: true}).fill("Nguyễn Văn An");
  await page.getByLabel("Điện thoại liên hệ", {exact: true}).fill("0912345678");
  await page.getByLabel("Ngày giờ đến (giờ Việt Nam)", {exact: true}).fill("2026-12-24T19:00");
  await page.getByLabel("Số khách", {exact: true}).fill("4");
  await page.getByRole("button", {name: "Gửi yêu cầu đặt bàn", exact: true}).click();
  await expect(page.getByRole("heading", {name: "Quán đã nhận yêu cầu đặt bàn", exact: true})).toBeVisible();

  await page.goto("/");
  await page.getByLabel("Tên người đặt", {exact: true}).fill("Trần Thị Bình");
  await page.getByLabel("Điện thoại liên hệ", {exact: true}).fill("0987654321");
  await page.getByLabel("Ngày giờ đến (giờ Việt Nam)", {exact: true}).fill("2026-12-24T20:00");
  await page.getByLabel("Số khách", {exact: true}).fill("2");
  await page.getByRole("button", {name: "Gửi yêu cầu đặt bàn", exact: true}).click();
  await expect(page.getByRole("heading", {name: "Quán đã nhận yêu cầu đặt bàn", exact: true})).toBeVisible();

  const staff = await browser.newPage();
  await staff.goto("/staff");
  await staff.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await staff.getByRole("button", {name: "Vào ca", exact: true}).click();
  await staff.getByRole("button", {name: "Lễ tân", exact: true}).click();

  const anCard = staff.locator(".card").filter({hasText: "Nguyễn Văn An"});
  await anCard.getByRole("button", {name: "Xác nhận đặt chỗ", exact: true}).click();
  await expect(anCard).toContainText("Đã xác nhận");
  await anCard.getByRole("button", {name: "Khách đã đến", exact: true}).click();
  await expect(anCard).toHaveCount(0);

  const binhCard = staff.locator(".card").filter({hasText: "Trần Thị Bình"});
  staff.once("dialog", dialog => dialog.accept());
  await binhCard.getByRole("button", {name: "Hủy đặt chỗ", exact: true}).click();
  await expect(binhCard).toHaveCount(0);

  const guest = await browser.newPage({viewport: {width: 390, height: 844}});
  await guest.goto("/#table=B12");
  await expect(guest.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
  await guest.getByRole("button", {name: "Gọi nhân viên", exact: true}).click();
  await guest.locator("#view").getByRole("button", {name: "Gọi nhân viên", exact: true}).click();
  await expect(guest.getByRole("button", {name: /Gọi nhân viên · Đã gửi/})).toBeDisabled();

  await staff.getByRole("button", {name: "Tải lại", exact: true}).click();
  const reqRow = staff.locator(".line").filter({hasText: "Bàn B12"});
  await reqRow.getByRole("button", {name: "Đã xử lý", exact: true}).click();
  await expect(reqRow).toHaveCount(0);

  await guest.getByRole("button", {name: "Tải lại", exact: true}).click();
  await expect(guest.locator("#view")).toContainText("Gọi nhân viên · Đã xử lý");
  await expect(guest.locator("#view").getByRole("button", {name: "Gọi nhân viên", exact: true})).toBeEnabled();

  await guest.close();
  await staff.close();
});

test("Thu ngân tra điểm, admin đổi voucher cá nhân và áp dụng thanh toán, đóng bàn trống", async ({page, request}) => {
  const headers = {Authorization: "Bearer e2e-staff"};
  const getB05 = async () => {
    const dash = await (await request.get("/api/staff/dashboard", {headers})).json();
    return dash.tables.find(t => t.id === "B05");
  };
  expect((await request.post("/api/staff/open", {headers, data: {table: "B05"}})).ok()).toBeTruthy();
  const s1 = await getB05();
  expect((await request.post("/api/order", {
    headers: {"X-Table-Token": s1.token},
    data: {items: {beef: 3}, prices: {beef: 89000}, note: "", key: "reward-earn-e2e-01"},
  })).ok()).toBeTruthy();
  expect((await request.post("/api/staff/checkout", {
    headers,
    data: {session: s1.session_id, member: "MEM15", voucher: "", expected: 267000},
  })).ok()).toBeTruthy();

  await page.goto("/staff");
  await page.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();

  await page.getByRole("button", {name: "Thu ngân", exact: true}).click();
  await page.getByLabel("Tra điểm hội viên", {exact: true}).fill("MEM15");
  await page.getByRole("button", {name: "Tra điểm", exact: true}).click();
  await expect(page.locator("dialog")).toContainText("26 điểm");
  await page.getByRole("button", {name: "Đóng", exact: true}).click();

  await page.getByRole("button", {name: "Quản trị", exact: true}).click();
  await page.getByRole("button", {name: "Đổi điểm", exact: true}).click();
  await page.getByLabel("Mã hội viên", {exact: true}).fill("MEM15");
  await page.getByRole("button", {name: "Tra cứu điểm và voucher", exact: true}).click();
  await page.getByRole("button", {name: "Đổi 20 điểm lấy voucher", exact: true}).click();
  const statusText = await page.getByRole("status").textContent();
  const voucherCode = statusText.match(/là ([A-Z0-9-]+)/)?.[1];
  expect(voucherCode).toBeTruthy();

  expect((await request.post("/api/staff/open", {headers, data: {table: "B05"}})).ok()).toBeTruthy();
  const s2 = await getB05();
  expect((await request.post("/api/order", {
    headers: {"X-Table-Token": s2.token},
    data: {items: {beef: 1}, prices: {beef: 89000}, note: "", key: "reward-use-e2e-02"},
  })).ok()).toBeTruthy();

  await page.getByRole("button", {name: "Sơ đồ bàn", exact: true}).click();
  const b05 = page.locator(".card").filter({has: page.getByRole("heading", {name: "Bàn B05", exact: true})});
  await b05.getByRole("button", {name: "Tính tiền", exact: true}).click();
  await page.getByLabel("Mã hội viên (tùy chọn)", {exact: true}).fill("MEM15");
  await page.getByLabel("Voucher (tùy chọn)", {exact: true}).fill(voucherCode);
  await page.getByRole("button", {name: "Xem tiền cần thu", exact: true}).click();
  await expect(page.locator("dialog")).toContainText("79.000");
  await page.getByRole("button", {name: "Đã nhận đủ tiền mặt", exact: true}).click();
  await page.getByRole("button", {name: "Đóng", exact: true}).click();

  await b05.getByRole("button", {name: "Mở bàn", exact: true}).click();
  await page.getByRole("button", {name: "Gọi món lẻ", exact: true}).click();
  await page.getByRole("button", {name: "Đóng", exact: true}).click();
  await b05.getByRole("button", {name: "Tính tiền", exact: true}).click();
  await page.getByRole("button", {name: "Đóng bàn trống", exact: true}).click();
  await expect(b05).toContainText("Bàn trống");
});

test("Giao diện không tràn ngang trên di động 390x844 và desktop", async ({page, browser}) => {
  const pageErrors = [];
  page.on("pageerror", err => pageErrors.push(err.message));
  const noOverflow = async target => {
    const fits = await target.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBeTruthy();
  };

  await page.setViewportSize({width: 390, height: 844});
  await page.goto("/");
  await noOverflow(page);

  await page.goto("/#table=B05");
  await expect(page.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
  await noOverflow(page);
  await page.locator(".card").first().getByRole("button", {name: "+ Thêm", exact: true}).click();
  await expect(page.locator(".cartbar")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", {name: /Xem giỏ/}).click();
  await expect(page.locator("dialog")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", {name: "Đóng", exact: true}).click();
  for (const guestTab of ["Món đã gọi", "Gọi nhân viên", "Chọn món"]) {
    await page.getByRole("button", {name: guestTab, exact: true}).click();
    await noOverflow(page);
  }

  const staffMobile = await browser.newPage({viewport: {width: 390, height: 844}});
  staffMobile.on("pageerror", err => pageErrors.push(err.message));
  await staffMobile.goto("/staff");
  await noOverflow(staffMobile);
  await staffMobile.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await staffMobile.getByRole("button", {name: "Vào ca", exact: true}).click();
  for (const nav of ["Sơ đồ bàn", "Bếp", "Lễ tân", "Thực đơn", "Thu ngân", "Quản trị", "Ca và quỹ", "Trạm bếp", "Nhân viên"]) {
    await staffMobile.getByRole("button", {name: nav, exact: true}).click();
    await noOverflow(staffMobile);
  }
  await staffMobile.setViewportSize({width: 1280, height: 800});
  await noOverflow(staffMobile);
  await staffMobile.close();
  expect(pageErrors).toEqual([]);
});

test("Toàn bộ tab quản trị (voucher, phiếu thu, chip nhóm), khóa tài khoản, lỗi đăng nhập và xóa hết giỏ", async ({page, browser}) => {
  const pageErrors = [];
  page.on("pageerror", err => pageErrors.push(err.message));

  await page.goto("/staff");
  await page.getByLabel("Tên đăng nhập", {exact: true}).fill("khong-ton-tai");
  await page.getByLabel("Mật khẩu", {exact: true}).fill("sai-mat-khau");
  await page.getByRole("button", {name: "Đăng nhập", exact: true}).click();
  await expect(page.getByRole("status")).toContainText(/không đúng|Sai/i);

  await page.getByLabel("Mã nhân viên", {exact: true}).fill("e2e-staff");
  await page.getByRole("button", {name: "Vào ca", exact: true}).click();

  await page.getByRole("button", {name: "Quản trị", exact: true}).click();
  await page.getByRole("button", {name: "Thêm món", exact: true}).click();
  await page.locator('[data-pick-cat="Tráng miệng"]').click();
  await expect(page.getByLabel("Nhóm món", {exact: true})).toHaveValue("Tráng miệng");
  await page.getByRole("button", {name: "Quay lại", exact: true}).click();

  await page.getByRole("button", {name: "Chiến dịch voucher", exact: true}).click();
  await page.getByRole("button", {name: "Tạo voucher", exact: true}).click();
  await page.getByLabel("Mã voucher", {exact: true}).fill("VIP99");
  await page.getByLabel("Số tiền giảm (đồng)", {exact: true}).fill("15000");
  await page.getByLabel("Giá trị đơn tối thiểu (đồng)", {exact: true}).fill("100000");
  await page.getByLabel("Tổng số lượt được dùng", {exact: true}).fill("5");
  await page.getByRole("button", {name: "Lưu thay đổi", exact: true}).click();
  const voucherCard = page.locator(".card").filter({hasText: "VIP99"});
  await expect(voucherCard).toContainText("15.000");
  await voucherCard.getByRole("button", {name: "Chỉnh sửa", exact: true}).click();
  await page.getByLabel("Số tiền giảm (đồng)", {exact: true}).fill("20000");
  await page.getByRole("button", {name: "Lưu thay đổi", exact: true}).click();
  await expect(voucherCard).toContainText("20.000");

  await page.getByRole("button", {name: "Lịch sử phiếu thu", exact: true}).click();
  await page.getByLabel("Tra theo mã phiếu, mã bàn hoặc mã hội viên", {exact: true}).fill("B05");
  await page.getByRole("button", {name: "Tìm phiếu", exact: true}).click();
  await expect(page.locator("article.panel").first()).toContainText("Bàn B05");
  await page.locator("article.panel").first().getByRole("button", {name: "Chi tiết phiếu", exact: true}).click();
  await expect(page.getByRole("heading", {name: "Phiếu thu · Bàn B05", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Trở về danh sách", exact: true}).click();
  await expect(page.getByRole("button", {name: "Tìm phiếu", exact: true})).toBeVisible();

  await page.getByRole("button", {name: "Nhân viên", exact: true}).click();
  await page.getByLabel("Tên đăng nhập mới", {exact: true}).fill("waiter-ui");
  await page.getByLabel("Tên nhân viên", {exact: true}).fill("Phục vụ UI");
  await page.getByLabel("Vai trò", {exact: true}).selectOption("waiter");
  await page.getByLabel("Mật khẩu ban đầu", {exact: true}).fill("waiter-pass");
  await page.getByRole("button", {name: "Tạo tài khoản nhân viên", exact: true}).click();
  const accCard = page.locator(".card").filter({hasText: "Phục vụ UI"});
  await expect(accCard).toContainText("Đang hoạt động");
  await accCard.getByRole("button", {name: "Khóa tài khoản", exact: true}).click();
  await expect(accCard).toContainText("Đã khóa");

  const staffSession = await browser.newPage();
  staffSession.on("pageerror", err => pageErrors.push(err.message));
  await staffSession.goto("/staff");
  await staffSession.getByLabel("Tên đăng nhập", {exact: true}).fill("waiter-ui");
  await staffSession.getByLabel("Mật khẩu", {exact: true}).fill("waiter-pass");
  await staffSession.getByRole("button", {name: "Đăng nhập", exact: true}).click();
  await expect(staffSession.getByRole("status")).toContainText("Tài khoản nhân viên đã bị vô hiệu hóa");

  await accCard.getByRole("button", {name: "Mở lại tài khoản", exact: true}).click();
  await expect(accCard).toContainText("Đang hoạt động");
  await staffSession.getByRole("button", {name: "Đăng nhập", exact: true}).click();
  await expect(staffSession.getByRole("button", {name: "Sơ đồ bàn", exact: true})).toBeVisible();
  await staffSession.close();

  const guest = await browser.newPage({viewport: {width: 390, height: 844}});
  guest.on("pageerror", err => pageErrors.push(err.message));
  await guest.goto("/#table=B05");
  await expect(guest.getByRole("heading", {name: "Thực đơn tại bàn", exact: true})).toBeVisible();
  await guest.locator(".card").filter({hasText: "Ba chỉ bò sốt lê"}).getByRole("button", {name: "+ Thêm", exact: true}).click();
  await guest.getByRole("button", {name: /Xem giỏ/}).click();
  await guest.locator("dialog").getByRole("button", {name: "Giảm số lượng Ba chỉ bò sốt lê", exact: true}).click();
  await expect(guest.locator("dialog")).not.toBeVisible();
  await expect(guest.getByRole("status")).toContainText("Giỏ món đang trống.");
  await expect(guest.locator(".cartbar")).toHaveCount(0);
  await guest.close();
  expect(pageErrors).toEqual([]);
});
