import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let temporary, requestIdMod, formatMod, formsMod, uiMod, workflowMod, domMod;

before(async () => {
  temporary = await mkdtemp(join(tmpdir(), "nuong-web-shared-"));
  const entries = [
    ["request-id", "apps/web/src/shared/request-id.ts"],
    ["format", "apps/web/src/shared/format.ts"],
    ["forms", "apps/web/src/shared/forms.ts"],
    ["ui", "apps/web/src/shared/ui.ts"],
    ["order-workflow", "apps/web/src/shared/order-workflow.ts"],
    ["dom", "apps/web/src/shared/dom.ts"],
  ];
  const modules = {};
  for (const [name, entry] of entries) {
    const out = join(temporary, `${name}.mjs`);
    await build({
      entryPoints: [entry],
      outfile: out,
      bundle: true,
      platform: "node",
      format: "esm",
      logLevel: "silent",
    });
    modules[name] = await import(pathToFileURL(out).href);
  }
  requestIdMod = modules["request-id"];
  formatMod = modules["format"];
  formsMod = modules["forms"];
  uiMod = modules["ui"];
  workflowMod = modules["order-workflow"];
  domMod = modules["dom"];
});

after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

test("persistedRequestKey reuses the same key across retries until cleared", () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  const first = requestIdMod.persistedRequestKey("reward-KH01", storage);
  assert.match(first, /^[a-f0-9]{32}$/);
  assert.equal(requestIdMod.persistedRequestKey("reward-KH01", storage), first);
  requestIdMod.clearRequestKey("reward-KH01", storage);
  const next = requestIdMod.persistedRequestKey("reward-KH01", storage);
  assert.notEqual(next, first);
});

test("timeOnly and dateTime handle SQLite UTC timestamps consistently in Vietnam timezone", () => {
  const time = formatMod.timeOnly("2026-12-03 03:05:09");
  assert.match(time, /10:05:09/);
  assert.match(formatMod.dateTime("2026-12-03T03:05:09Z"), /10:05:09/);
});

test("order workflow transitions and permission gates match kitchen and station rules", () => {
  assert.equal(workflowMod.NEXT_ORDER_STATUS.received, "cooking");
  assert.equal(workflowMod.NEXT_ORDER_STATUS.cooking, "ready");
  assert.equal(workflowMod.NEXT_ORDER_STATUS.ready, "served");
  assert.equal(workflowMod.NEXT_ORDER_STATUS.served, undefined);
  assert.equal(workflowMod.ADVANCE_ORDER_LABEL.ready, "Đã phục vụ");
  assert.equal(workflowMod.canAdvanceOrder("received", (p) => p === "kitchen:advance"), true);
  assert.equal(workflowMod.canAdvanceOrder("received", (p) => p === "order:serve"), false);
  assert.equal(workflowMod.canAdvanceOrder("ready", (p) => p === "order:serve"), true);
  assert.equal(workflowMod.canAdvanceOrder("ready", (p) => p === "kitchen:advance"), false);
  assert.equal(workflowMod.canAdvanceOrder("served", () => true), false);
});

test("form and UI helpers escape attributes, labels and render stat cards and receipt lines", () => {
  const select = formsMod.selectInput(
    'Vai trò <x>',
    "role",
    [{ value: "a&b", label: "Quản lý <1>" }, { value: "cashier", label: "Thu ngân" }],
    "a&b",
    'id="account-role" required',
  );
  assert.match(select, /<label for="account-role">Vai trò &lt;x&gt;<\/label><select name="role" id="account-role"/);
  assert.match(select, /<option value="a&amp;b" selected>Quản lý &lt;1&gt;<\/option>/);

  const autoIdSelect = formsMod.selectInput("Loại", "kind", [{ value: "in", label: "Nộp" }], "in");
  assert.match(autoIdSelect, /<label for="(field-\d+)">Loại<\/label><select name="kind" id="\1"/);

  const text = formsMod.textInput("Tên đăng nhập", "username", "abc", 'required');
  assert.match(text, /<label for="(field-\d+)">Tên đăng nhập<\/label><input name="username" id="\1" required value="abc">/);

  const toggle = formsMod.booleanSelect("Đang bán", "available", 1);
  assert.match(toggle, /<option value="1" selected>Bật<\/option>/);

  const area = formsMod.textareaInput("Mô tả", "description", '<script>"alert"</script>', 'maxlength="500"');
  assert.match(area, /<label for="(field-\d+)">Mô tả<\/label><textarea name="description" id="\1" maxlength="500">&lt;script&gt;&quot;alert&quot;&lt;\/script&gt;<\/textarea>/);

  const cards = uiMod.statCards([["Quỹ dự kiến", "110.000 đ"]], "h3");
  assert.match(cards, /<div class="card"><small>Quỹ dự kiến<\/small><h3>110\.000 đ<\/h3><\/div>/);

  const lines = uiMod.receiptLines([{ name: "Ba chỉ bò", qty: 2, price: 89000 }], true);
  assert.match(lines, /2 × Ba chỉ bò/);
  assert.match(lines, /89\.000 đ\/phần/);
  assert.match(lines, /178\.000 đ/);
});

test("bindActionClick uses addEventListener without overwriting sibling handlers and enforces shared lock", async () => {
  const buttonA = { disabled: false, dataset: { a: "1" } };
  const buttonB = { disabled: false, dataset: { b: "2" } };
  class FakeElement {}
  const origElement = globalThis.Element;
  globalThis.Element = FakeElement;
  const targetA = Object.assign(new FakeElement(), { closest: (sel) => (sel === "[data-a]" ? buttonA : null) });
  const targetB = Object.assign(new FakeElement(), { closest: (sel) => (sel === "[data-b]" ? buttonB : null) });
  const listeners = [];
  const mount = { addEventListener: (type, fn) => { if (type === "click") listeners.push(fn); } };
  let callsA = 0;
  let callsB = 0;
  let capturedError = null;
  let release;
  try {
    uiMod.bindActionClick(
      mount,
      "[data-a]",
      async () => {
        callsA++;
        await new Promise((resolve) => { release = resolve; });
        throw new Error("boom");
      },
      { onError: (err) => { capturedError = err; } },
    );
    uiMod.bindActionClick(mount, "[data-b]", async () => { callsB++; });
    assert.equal(listeners.length, 2);

    const firstRun = listeners[0]({ target: targetA });
    assert.equal(buttonA.disabled, true);
    await listeners[1]({ target: targetB });
    assert.equal(callsB, 0);
    release();
    await firstRun;
    assert.equal(buttonA.disabled, false);
    assert.equal(capturedError.message, "boom");

    await listeners[1]({ target: targetB });
    assert.equal(callsB, 1);
  } finally {
    globalThis.Element = origElement;
  }
});

test("setHtmlIfChanged avoids overwriting identical DOM and setViewText invalidates cache", () => {
  let innerWrites = 0;
  let markup = "";
  const container = {
    textContent: "",
    get innerHTML() {
      return markup;
    },
    set innerHTML(value) {
      innerWrites++;
      markup = value;
    },
  };
  const origDoc = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === "view" ? container : null),
  };
  try {
    assert.equal(domMod.setHtmlIfChanged(container, "<p>A</p>"), true);
    assert.equal(domMod.setHtmlIfChanged(container, "<p>A</p>"), false);
    assert.equal(innerWrites, 1);

    domMod.setViewText("Đang tải…");
    assert.equal(container.textContent, "Đang tải…");
    assert.equal(domMod.setHtmlIfChanged(container, "<p>A</p>"), true);
    assert.equal(innerWrites, 2);
  } finally {
    globalThis.document = origDoc;
  }
});
