import { message } from "./format";

let busy = false;
const renderedHtml = new WeakMap<HTMLElement, string>();

export const isActionBusy = () => busy;

/** Replace container HTML only when markup changes so active buttons stay mounted across polls. */
export function setHtmlIfChanged(container: HTMLElement, html: string) {
  if (renderedHtml.get(container) === html) return false;
  renderedHtml.set(container, html);
  container.innerHTML = html;
  return true;
}

export function setViewText(text: string) {
  const view = element("view");
  renderedHtml.delete(view);
  view.textContent = text;
}

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error("Thiếu thành phần giao diện " + id);
  return node as T;
}

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const esc = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => entities[c]);

export function notice(value: string) {
  element("notice").textContent = value;
}

function reportError(error: unknown) {
  const dialog =
    typeof document !== "undefined"
      ? (document.getElementById("modal") as HTMLDialogElement | null)
      : null;
  if (dialog?.open) {
    const sheet = element("sheet");
    let alert = sheet.querySelector("[role=alert]");
    if (!alert) {
      alert = document.createElement("p");
      alert.setAttribute("role", "alert");
      sheet.append(alert);
    }
    alert.textContent = message(error);
    return;
  }
  notice(message(error));
}

export function mountView(loadingText = "Đang tải…"): HTMLElement {
  const mount = document.createElement("section");
  const view = element("view");
  renderedHtml.delete(view);
  view.replaceChildren(mount);
  mount.textContent = loadingText;
  return mount;
}

export async function runWithDisabledButton(
  button: HTMLButtonElement | null,
  work: () => Promise<void>,
  onError?: (error: unknown) => void,
) {
  if (!button || button.disabled || busy) return;
  busy = true;
  button.disabled = true;
  try {
    await work();
  } catch (error) {
    if (onError) onError(error);
    else reportError(error);
  } finally {
    busy = false;
    button.disabled = false;
  }
}
