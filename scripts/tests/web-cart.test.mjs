import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let temporary, CartModel, renderMenu, resolveCategoryFilter;
before(async () => {
  temporary = await mkdtemp(join(tmpdir(), "nuong-web-cart-"));
  const output = join(temporary, "cart.mjs");
  const menuOutput = join(temporary, "menu.mjs");
  const uiOutput = join(temporary, "ui.mjs");
  await Promise.all([
    build({entryPoints: ["apps/web/src/features/ordering/cart-model.ts"], outfile: output, bundle: true, platform: "node", format: "esm", logLevel: "silent"}),
    build({entryPoints: ["apps/web/src/features/ordering/menu.ts"], outfile: menuOutput, bundle: true, platform: "node", format: "esm", logLevel: "silent"}),
    build({entryPoints: ["apps/web/src/shared/ui.ts"], outfile: uiOutput, bundle: true, platform: "node", format: "esm", logLevel: "silent"}),
  ]);
  ({CartModel} = await import(pathToFileURL(output).href));
  ({renderMenu} = await import(pathToFileURL(menuOutput).href));
  ({resolveCategoryFilter} = await import(pathToFileURL(uiOutput).href));
});
after(async () => { if (temporary) await rm(temporary, {recursive: true, force: true}); });
const menu = price => [{id: "beef", name: "Bò", category: "Thịt", description: "", price, available: true}];
function storage() {
  const values = new Map();
  return {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
}

test("reload after a lost response preserves the confirmed request and quoted prices", () => {
  const persistence = storage();
  const cart = new CartModel(persistence, "cart-table-a");
  cart.draft.items = {beef: 2};
  cart.draft.note = "Ít sốt";
  cart.draft.confirmRecentOrderIds = ["previous-order"];
  const submitted = structuredClone(cart.prepare(menu(89000)));
  assert.match(submitted.key, /^[a-f0-9]{32}$/);
  const reloaded = new CartModel(persistence, "cart-table-a");
  assert.deepEqual(reloaded.prepare(menu(99000)), submitted);
  assert.equal(reloaded.total(menu(89000)), 178000);
});

test("a definitive rejection releases request identity while keeping the cart; success clears only its table", () => {
  const persistence = storage();
  const cart = new CartModel(persistence, "cart-table-a");
  const other = new CartModel(persistence, "cart-table-b");
  cart.draft.items = {beef: 1};
  cart.draft.note = "Giữ ghi chú";
  cart.draft.confirmRecentOrderIds = ["previous-order"];
  const rejected = structuredClone(cart.prepare(menu(89000)));
  other.draft.items = {beef: 3};
  const otherRequest = structuredClone(other.prepare(menu(89000)));
  cart.resetRequest();
  cart.save();
  const corrected = new CartModel(persistence, "cart-table-a");
  const retry = corrected.prepare(menu(99000));
  assert.notEqual(retry.key, rejected.key);
  assert.equal(retry.prices.beef, 99000);
  assert.equal(retry.confirmRecentOrderIds, undefined);
  assert.deepEqual(retry.items, rejected.items);
  assert.equal(retry.note, rejected.note);
  corrected.clear();
  assert.deepEqual(new CartModel(persistence, "cart-table-a").draft, {items: {}, note: "", key: ""});
  assert.deepEqual(new CartModel(persistence, "cart-table-b").draft, otherRequest);
});

test("resolveCategoryFilter deduplicates categories and falls back to Tất cả when missing", () => {
  const catalog = [
    {id: "beef", name: "Bò", category: "Thịt nướng", description: "", price: 89000, available: true},
    {id: "pork", name: "Heo", category: "Thịt nướng", description: "", price: 79000, available: true},
    {id: "tea", name: "Trà", category: "Đồ uống", description: "", price: 25000, available: true},
  ];
  assert.deepEqual(resolveCategoryFilter(catalog, "Thịt nướng"), {
    categories: ["Tất cả", "Thịt nướng", "Đồ uống"],
    activeCategory: "Thịt nướng",
  });
  assert.deepEqual(resolveCategoryFilter(catalog, "Không tồn tại"), {
    categories: ["Tất cả", "Thịt nướng", "Đồ uống"],
    activeCategory: "Tất cả",
  });
});

test("renderMenu marks selected, sold-out, and buffet items while preserving core controls", () => {
  const html = renderMenu(
    [
      {id: "beef", name: "Bò", category: "Thịt nướng", description: "Ngon", price: 89000, available: true, included: false},
      {id: "tea", name: "Trà", category: "Đồ uống", description: "Mát", price: 25000, available: false, included: true},
    ],
    {items: {beef: 2}, note: "", key: ""},
    "Tất cả",
    true,
    178000,
  );
  assert.match(html, /card--selected/);
  assert.match(html, /card--soldout/);
  assert.match(html, /Trong gói/);
  assert.match(html, /\+ Thêm/);
  assert.match(html, /Xem giỏ · 2 phần · 178\.000/);
});
