import assert from "node:assert/strict";
import { test } from "node:test";
import {
  collectSymbols,
  exactDuplicateCandidates,
  similarDuplicateCandidates,
  unusedExportCandidates,
} from "../find-reuse.mjs";

test("reuse discovery records declarations and detects exact bodies despite comments and whitespace", () => {
  const first = collectSymbols("feature/a.ts", `export function first(value: number) {
    if (!Number.isFinite(value)) throw new Error("invalid");
    const result = value * 2; if (result < 10) { return result + 1; } return result - 1;
  }`);
  const second = collectSymbols("feature/b.ts", `export const second = (value: number) => {
    // Equivalent spelling is a candidate, not a semantic reuse decision.
    if(!Number.isFinite(value))throw new Error("invalid");
    const result=value*2;if(result<10){return result+1;}return result-1;
  };`);
  assert.equal(first[0].name, "first");
  assert.equal(first[0].line, 1);
  const groups = exactDuplicateCandidates([...first, ...second]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].map(item => item.name), ["first", "second"]);
  const different = collectSymbols("feature/c.ts", `function third(value: number) {
    if (!Number.isFinite(value)) throw new Error("invalid");
    const result = value * 3; if (result < 10) { return result + 1; } return result - 1;
  }`);
  assert.equal(exactDuplicateCandidates([...first, ...different]).length, 0);
});

test("similar clone detection catches Type-2 clones with renamed locals and changed literals while ignoring exact clones", () => {
  const one = collectSymbols("feature/a.ts", `export function bindOne(mount: HTMLElement) {
    mount.onclick = async (event) => {
      const btn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("[data-a]") : null;
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      try { await workA(btn.dataset.a); } finally { btn.disabled = false; }
    };
  }`);
  const two = collectSymbols("feature/b.ts", `export function bindTwo(root: HTMLElement) {
    root.onclick = async (e) => {
      const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("[data-b]") : null;
      if (!button || button.disabled) return;
      button.disabled = true;
      try { await workB(button.dataset.b); } finally { button.disabled = false; }
    };
  }`);
  assert.equal(exactDuplicateCandidates([...one, ...two]).length, 0);
  const similar = similarDuplicateCandidates([...one, ...two]);
  assert.equal(similar.length, 1);
  assert.deepEqual(similar[0].map(item => item.name), ["bindOne", "bindTwo"]);
});

test("unusedExportCandidates finds exported symbols with no production importers while respecting barrel/namespace imports", () => {
  const unused = unusedExportCandidates(new Map([
    ["apps/web/src/app/bootstrap.ts", 'import { used } from "../shared/helper"; import * as ns from "../shared/ns"; used(); ns.kept();'],
    ["apps/web/src/shared/helper.ts", "export function used() {} export function orphan() {}"],
    ["apps/web/src/shared/ns.ts", "export const kept = () => 1;"],
  ]));
  assert.deepEqual(unused.map((item) => `${item.file}:${item.name}`), ["apps/web/src/shared/helper.ts:orphan"]);
});
