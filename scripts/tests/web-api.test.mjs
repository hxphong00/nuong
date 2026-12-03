import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let temporary, api, ApiError, configureApi;
before(async () => {
  temporary = await mkdtemp(join(tmpdir(), "nuong-web-api-"));
  const output = join(temporary, "api.mjs");
  await build({entryPoints: ["apps/web/src/shared/api.ts"], outfile: output, bundle: true, platform: "node", format: "esm", logLevel: "silent"});
  ({api, ApiError, configureApi} = await import(pathToFileURL(output).href));
});
after(async () => { if (temporary) await rm(temporary, {recursive: true, force: true}); });

test("transport reads current credentials and retains structured confirmation errors", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  const warning = {error: "Món này vừa được gọi", code: "RECENT_ORDER_CONFIRMATION", recentItems: [{productId: "beef", name: "Bò", qty: 1, secondsAgo: 5, orderId: "order-a"}], recentOrderIds: ["order-a"]};
  let currentKey = "old-session";
  configureApi({staff: true, tableToken: "table-session", getStaffKey: () => currentKey});
  globalThis.fetch = async (path, options) => {
    requests.push({path, options});
    return new Response(JSON.stringify(warning), {status: 409, headers: {"Content-Type": "application/json"}});
  };
  try {
    currentKey = "new-session";
    const body = {items: {beef: 1}, prices: {beef: 89000}, note: "", key: "request-key"};
    await assert.rejects(api("/api/order", body), error => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, warning.code);
      assert.equal(error.message, warning.error);
      assert.deepEqual(error.details, warning);
      return true;
    });
    assert.equal(requests[0].options.headers.Authorization, "Bearer new-session");
    assert.equal(requests[0].options.headers["X-Table-Token"], "table-session");
    assert.equal(requests[0].options.method, "POST");
    assert.deepEqual(JSON.parse(requests[0].options.body), body);
    configureApi({staff: false, tableToken: "guest-table", getStaffKey: () => currentKey});
    await assert.rejects(api("/api/menu"), ApiError);
    assert.equal(requests[1].options.headers.Authorization, undefined);
    assert.equal(requests[1].options.headers["X-Table-Token"], "guest-table");
    assert.equal(requests[1].options.method, undefined);
  } finally { globalThis.fetch = originalFetch; }
});
