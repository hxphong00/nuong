import { esc, runWithDisabledButton } from "./dom";

interface SelectOption {
  value: string | number;
  label: string | number;
}

let nextFieldId = 0;

function fieldAttributes(attributes: string) {
  const existingId = /\bid\s*=\s*"([^"]+)"/i.exec(attributes)?.[1];
  const id = existingId || `field-${++nextFieldId}`;
  const clean = existingId ? attributes : `id="${esc(id)}" ${attributes}`.trim();
  return { id, clean };
}

export function textInput(
  label: string,
  name: string,
  value: string | number = "",
  attributes = "",
) {
  const { id, clean } = fieldAttributes(attributes);
  return `<label for="${esc(id)}">${esc(label)}</label><input name="${esc(name)}" ${clean} value="${esc(value)}">`;
}

export function moneyInput(
  label: string,
  name: string,
  value: string | number = "",
  minimum = 0,
) {
  return textInput(
    label,
    name,
    value,
    `type="number" min="${minimum}" max="1000000000" step="1" required`,
  );
}

export function textareaInput(
  label: string,
  name: string,
  value = "",
  attributes = "",
) {
  const { id, clean } = fieldAttributes(attributes);
  return `<label for="${esc(id)}">${esc(label)}</label><textarea name="${esc(name)}" ${clean}>${esc(value)}</textarea>`;
}

export function selectInput(
  label: string,
  name: string,
  options: readonly SelectOption[],
  selected: string | number = "",
  attributes = "",
) {
  const { id, clean } = fieldAttributes(attributes);
  const rendered = options
    .map((option) => {
      const value = String(option.value);
      return `<option value="${esc(value)}" ${value === String(selected) ? "selected" : ""}>${esc(option.label)}</option>`;
    })
    .join("");
  return `<label for="${esc(id)}">${esc(label)}</label><select name="${esc(name)}" ${clean}>${rendered}</select>`;
}

export function booleanSelect(
  label: string,
  name: string,
  value: number | boolean,
) {
  return selectInput(
    label,
    name,
    [
      { value: "1", label: "Bật" },
      { value: "0", label: "Tắt" },
    ],
    value ? "1" : "0",
  );
}

function formValues(
  form: HTMLFormElement,
  trim = false,
): Record<string, string> {
  return Object.fromEntries(
    Array.from(new FormData(form), ([name, value]) => [
      name,
      trim ? String(value).trim() : String(value),
    ]),
  );
}

export function bindFormSubmit(
  mount: HTMLElement,
  submit: (
    form: HTMLFormElement,
    fields: Record<string, string>,
  ) => Promise<void>,
  options: { trim?: boolean; onError?: (error: unknown) => void } = {},
) {
  mount.addEventListener("submit", async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>(
      "button[type=submit],button:not([type])",
    );
    await runWithDisabledButton(
      button,
      () => submit(form, formValues(form, options.trim)),
      options.onError,
    );
  });
}
