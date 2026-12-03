import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeSources, productionFile, scanProject } from './checker.mjs';

const check = files => analyzeSources(new Map(Object.entries(files)));
const codes = files => check(files).map(problem => problem.code);
const service = 'apps/api/src/modules/sales/services/sales.service.ts';
const controller = 'apps/api/src/modules/sales/controllers/sales.controller.ts';
const db = 'apps/api/src/infrastructure/database/database.service.ts';
const repo = 'apps/api/src/modules/sales/repositories/sales.repository.ts';

test('production sources in the repository satisfy the architecture gate', () => {
  assert.deepEqual(scanProject(), []);
});

test('production graph ignores tests and declarations, not feature source files', () => {
  assert.equal(productionFile('apps/web/src/features/menu/menu.ts'), true);
  for (const file of ['apps/api/src/foo.d.ts', 'apps/api/src/foo.d.mts', 'apps/api/src/tests/foo.ts', 'apps/web/src/features/menu/menu.test.ts'])
    assert.equal(productionFile(file), false);
  assert.deepEqual(check({
    'apps/web/src/tests/a.ts': 'import "../tests/b";',
    'apps/web/src/tests/b.ts': 'import "../tests/a";',
  }), []);
});

test('controllers cannot import repositories through renamed re-export barrels', () => {
  const files = {
    [controller]: 'import { Storage as Persistence } from "../public";',
    'apps/api/src/modules/sales/public/index.ts': 'export { SalesRepository as Storage } from "../repositories/sales.repository";',
    [repo]: 'export class SalesRepository {}',
  };
  assert.ok(codes(files).includes('api-controller-repository'));
  assert.equal(check(files).find(problem => problem.code === 'api-controller-repository').line, 1);
});

test('export-star barrels and import/export aliases cannot hide direct database access', () => {
  const direct = {
    [service]: 'import { Store } from "../public";',
    'apps/api/src/modules/sales/public/index.ts': 'export * from "../storage";',
    'apps/api/src/modules/sales/storage.ts': 'import { DatabaseService as DB } from "../../infrastructure/database/database.service"; export { DB as Store };',
    [db]: 'export class DatabaseService {}',
  };
  assert.ok(codes(direct).includes('api-direct-database'));
  assert.ok(codes({ [controller]: 'import { DatabaseService as Storage } from "unknown-barrel";' }).includes('api-persistence-symbol'));
});

test('services and controllers reject SQL literals and interpolated SQL templates', () => {
  for (const code of [
    'const statement = "SELECT * FROM orders";',
    'const statement = `UPDATE orders SET status=${status}`;',
    'const statement = `INSERT INTO orders VALUES(${id})`;',
  ]) assert.ok(codes({ [service]: code }).includes('api-inline-sql'), code);
  assert.deepEqual(check({ [service]: 'const message = "Chọn món cần cập nhật";' }), []);
  assert.deepEqual(check({ [repo]: 'const sql = "SELECT * FROM orders";' }), []);
});

test('backend common code cannot depend on feature types or re-exported feature code', () => {
  const files = {
    'apps/api/src/common/types/actor.ts': 'import type { Staff } from "../../modules/roles/types/staff.types";',
    'apps/api/src/modules/roles/types/staff.types.ts': 'export interface Staff { id: string }',
  };
  assert.ok(codes(files).includes('api-common-feature'));
  assert.ok(codes({
    'apps/api/src/common/public.ts': 'export * from "../modules/roles/types/staff.types";',
    'apps/api/src/modules/roles/types/staff.types.ts': 'export interface Staff { id: string }',
  }).includes('api-common-feature'));
});

test('a feature cannot access another feature repository even through a barrel', () => {
  assert.ok(codes({
    [service]: 'import { Storage } from "../../inventory/public";',
    'apps/api/src/modules/inventory/public.ts': 'export { InventoryRepository as Storage } from "./repositories/inventory.repository";',
    'apps/api/src/modules/inventory/repositories/inventory.repository.ts': 'export class InventoryRepository {}',
  }).includes('api-cross-repository'));
  assert.deepEqual(check({
    [service]: 'import { InventoryService } from "../../inventory/services/inventory.service";',
    'apps/api/src/modules/inventory/services/inventory.service.ts': 'export class InventoryService {}',
  }), []);
});

test('web shared code cannot depend on features or app, including type-only imports', () => {
  for (const target of ['../features/menu/types', '../app/bootstrap']) {
    assert.ok(codes({
      'apps/web/src/shared/contracts.ts': `import type { Thing } from "${target}";`,
      [`apps/web/src/${target.slice(3)}.ts`]: 'export interface Thing {}',
    }).includes('web-shared-feature'));
  }
});

test('web cross-feature private imports fail while app composition and public gateways pass', () => {
  const ordering = 'apps/web/src/features/ordering/order.ts';
  const billing = 'apps/web/src/features/billing/bill.ts';
  assert.ok(codes({
    [ordering]: 'import { quote } from "../billing/bill";',
    [billing]: 'export const quote = () => 1;',
  }).includes('web-feature-private'));
  assert.deepEqual(check({
    'apps/web/src/app/bootstrap.ts': 'import { order } from "../features/ordering/order"; import { quote } from "../features/billing/bill";',
    [ordering]: 'export const order = () => 1;', [billing]: 'export const quote = () => 1;',
  }), []);
  assert.deepEqual(check({
    [ordering]: 'import { quote } from "../billing";',
    'apps/web/src/features/billing/index.ts': 'export { quote } from "./bill";', [billing]: 'export const quote = () => 1;',
  }), []);
  assert.ok(codes({
    [ordering]: 'import { start } from "../../app/bootstrap";',
    'apps/web/src/app/bootstrap.ts': 'export const start = () => 1;',
  }).includes('web-feature-app'));
});

test('cycles include type imports, dynamic imports, require, import equals, and export barrels', () => {
  const a = 'apps/web/src/shared/a.ts', b = 'apps/web/src/shared/b.ts';
  for (const statement of [
    'import type { B } from "./b";', 'type B = import("./b").B;', 'export * from "./b";',
    'const b = import("./b");', 'const b = require("./b");', 'import b = require("./b");',
  ]) {
    const found = check({ [a]: statement, [b]: 'import "./a.js"; export interface B {}' });
    assert.equal(found.filter(problem => problem.code === 'import-cycle').length, 1, statement);
  }
  assert.ok(codes({ [a]: 'import "./a";' }).includes('import-cycle'));
});

test('namespace barrels cannot conceal persistence and cycles terminate safely', () => {
  assert.ok(codes({
    [controller]: 'import * as Storage from "../public";',
    'apps/api/src/modules/sales/public.ts': 'export * from "./repositories/sales.repository";',
    [repo]: 'export class SalesRepository {}',
  }).includes('api-controller-repository'));
  const result = check({
    [controller]: 'import { X } from "../a";',
    'apps/api/src/modules/sales/a.ts': 'export * from "./b";',
    'apps/api/src/modules/sales/b.ts': 'export * from "./a";',
  });
  assert.ok(result.some(problem => problem.code === 'import-cycle'));
});


test('default assignments retain the origin of an imported repository symbol', () => {
  const found = codes({
    [controller]: 'import Storage from "../../inventory/public"; const repo = new Storage();',
    'apps/api/src/modules/inventory/public.ts': 'import { InventoryRepository as Storage } from "./repositories/inventory.repository"; export default Storage;',
    'apps/api/src/modules/inventory/repositories/inventory.repository.ts': 'export class InventoryRepository {}',
  });
  assert.ok(found.includes('api-controller-repository'));
  assert.ok(found.includes('api-cross-repository'));
  // Forwarding an allowed service through the same syntax must remain valid.
  assert.deepEqual(check({
    [controller]: 'import Service from "../public";',
    'apps/api/src/modules/sales/public.ts': 'import { SalesService } from "./services/sales.service"; export default SalesService;',
    [service]: 'export class SalesService {}',
  }), []);
});

test('namespace imports follow locally re-exported imported symbols', () => {
  const found = codes({
    [controller]: 'import * as Storage from "../../inventory/public"; const repo = new Storage.InventoryRepository();',
    'apps/api/src/modules/inventory/public.ts': 'import { InventoryRepository as LocalRepo } from "./repositories/inventory.repository"; export { LocalRepo as InventoryRepository };',
    'apps/api/src/modules/inventory/repositories/inventory.repository.ts': 'export class InventoryRepository {}',
  });
  assert.ok(found.includes('api-controller-repository'));
  assert.ok(found.includes('api-cross-repository'));
  // Recursive local aliases must still stop, with their module cycle reported once.
  const recursive = check({
    [controller]: 'import * as Api from "../a";',
    'apps/api/src/modules/sales/a.ts': 'import { X } from "./b"; export { X };',
    'apps/api/src/modules/sales/b.ts': 'import { X } from "./a"; export { X };',
  });
  assert.equal(recursive.filter(problem => problem.code === 'import-cycle').length, 1);
});

test('common cannot import infrastructure and features cannot import another module internals or generic bucket names', () => {
  assert.ok(codes({
    'apps/api/src/common/utils/db-helper.ts': 'import { DatabaseService } from "../../infrastructure/database/database.service";',
    [db]: 'export class DatabaseService {}',
  }).includes('api-common-infrastructure'));
  assert.ok(codes({
    [service]: 'import { secret } from "../../roles/utils/credentials.util";',
    'apps/api/src/modules/roles/utils/credentials.util.ts': 'export const secret = () => 1;',
  }).includes('api-cross-internal'));
  assert.ok(codes({
    [controller]: 'import { otherSchema } from "../../inventory/dto/inventory.dto";',
    'apps/api/src/modules/inventory/dto/inventory.dto.ts': 'export const otherSchema = {};',
  }).includes('api-cross-dto'));
  assert.ok(codes({
    'apps/api/src/common/utils/helpers.ts': 'export const x = 1;',
    'apps/web/src/shared/utils.ts': 'export const y = 1;',
  }).filter(code => code === 'generic-bucket-filename').length === 2);
});

test('detects module-level and feature-level dependency cycles across separate files', () => {
  const apiProblems = check({
    'apps/api/src/modules/alpha/services/a.service.ts': 'import { BService } from "../../beta/services/b.service"; export class AService { constructor(b: BService) {} }',
    'apps/api/src/modules/beta/services/b.service.ts': 'export class BService {}',
    'apps/api/src/modules/beta/services/b-helper.service.ts': 'import { AOtherService } from "../../alpha/services/a-other.service"; export class BHelper {}',
    'apps/api/src/modules/alpha/services/a-other.service.ts': 'export class AOtherService {}',
  });
  assert.ok(apiProblems.some(problem => problem.code === 'api-module-cycle'));

  const webProblems = check({
    'apps/web/src/features/alpha/index.ts': 'import { b } from "../beta"; export const a = b;',
    'apps/web/src/features/alpha/local.ts': 'export const local = 1;',
    'apps/web/src/features/beta/index.ts': 'export { b } from "./impl";',
    'apps/web/src/features/beta/impl.ts': 'import { local } from "../alpha"; export const b = local;',
  });
  assert.ok(webProblems.some(problem => problem.code === 'web-feature-cycle'));
});
