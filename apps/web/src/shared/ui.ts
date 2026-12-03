import type { Dashboard, Item } from "./contracts";
import { element, esc, runWithDisabledButton } from "./dom";
import { money } from "./format";

export type ActionHandler = (action: string, value: string) => Promise<boolean>;

export interface FeatureContext {
  getDashboard: () => Dashboard;
  refresh: () => Promise<void>;
  render: () => void;
  setPage: (page: string) => void;
}

export interface FeatureScreen {
  render: (mode?: string) => void | Promise<void>;
  handleAction?: ActionHandler;
}

export function dataButton(
  label: string,
  data: Record<string, string | number>,
  className = "secondary",
  ariaLabel?: string,
) {
  const aria = ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : "";
  return `<button type="button" class="${esc(className)}"${aria} ${Object.entries(data).map(([key, value]) => `data-${key}="${esc(value)}"`).join(" ")}>${esc(label)}</button>`;
}

export const actionButton = (
  label: string,
  action: string,
  value = "",
  className = "secondary",
  ariaLabel?: string,
) => dataButton(label, { act: action, v: value }, className, ariaLabel);

export function modal(html: string) {
  element("sheet").innerHTML = html;
  const dialog = element<HTMLDialogElement>("modal");
  if (!dialog.open) dialog.showModal();
}

export function itemLines(items: readonly { name: string; qty: number }[]) {
  return items
    .map(
      (i) =>
        `<div class="actionline line"><span>${esc(i.name)}</span><b>× ${i.qty}</b></div>`,
    )
    .join("");
}

export function receiptLines(items: readonly Item[], unitPrice = false) {
  return items
    .map((item) => {
      const label = unitPrice
        ? `${esc(item.qty)} × ${esc(item.name)} <small>· ${esc(money(item.price))}/phần</small>`
        : `${esc(item.name)} × ${item.qty}`;
      return `<div class="actionline line"><span>${label}</span><b>${esc(money(item.qty * item.price))}</b></div>`;
    })
    .join("");
}

export function statCards(
  entries: readonly [string, string | number][],
  headingTag: "h2" | "h3" = "h2",
) {
  return (
    '<div class="grid">' +
    entries
      .map(
        ([label, value]) =>
          `<div class="card"><small>${esc(label)}</small><${headingTag}>${esc(value)}</${headingTag}></div>`,
      )
      .join("") +
    "</div>"
  );
}

export const submitButton = (label: string) =>
  `<p><button type="submit">${esc(label)}</button></p>`;

/** Deduplicate categories with "Tất cả" first and fall back when active vanishes. */
export function resolveCategoryFilter(
  items: readonly { category: string }[],
  selected: string,
): { categories: string[]; activeCategory: string } {
  const seen = new Set<string>();
  const categories = ["Tất cả"];
  for (const item of items) {
    const clean = item.category.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      categories.push(clean);
    }
  }
  const normalized = selected.trim();
  const activeCategory =
    normalized === "Tất cả" || seen.has(normalized) ? normalized : "Tất cả";
  return { categories, activeCategory };
}

export function bindActionClick(
  mount: HTMLElement,
  selector: string,
  run: (button: HTMLButtonElement) => Promise<void>,
  options: { onError?: (error: unknown) => void } = {},
) {
  mount.addEventListener("click", async (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>(selector)
        : null;
    await runWithDisabledButton(
      button,
      () => run(button!),
      options.onError,
    );
  });
}
