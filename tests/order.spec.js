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
  const pin = await page.locator("dialog small b").innerText();
  await page.getByRole("button", { name: "QR cố định dán bàn" }).click();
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
  await guest.getByLabel("Mã vào bàn").fill(pin);
  await guest.getByRole("button", { name: "Vào thực đơn" }).click();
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
