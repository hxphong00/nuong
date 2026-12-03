import { readFileSync, readdirSync } from 'node:fs';
import { join, posix, relative, resolve } from 'node:path';
import ts from 'typescript';

const apiRoot = 'apps/api/src/';
const webRoot = 'apps/web/src/';
const genericBucketFiles = new Set([
  'utils.ts', 'helpers.ts', 'helper.ts', 'common.ts', 'common.service.ts', 'shared.ts', 'misc.ts',
]);
const normalize = value => value.replaceAll('\\', '/').replace(/^\.\//, '');
const feature = file => /^apps\/api\/src\/modules\/([^/]+)\//.exec(file)?.[1];
const webFeature = file => /^apps\/web\/src\/features\/([^/]+)\//.exec(file)?.[1];
const repository = file => /(?:\/repositories\/|\.repository\.[cm]?ts$)/.test(file);
const featureInternal = file => /\/(?:utils|adapters|controllers)\//.test(file);
const dtoFile = file => /\/dto\//.test(file);
const database = file => /(?:\/database\.service\.ts$|^(?:node:sqlite|sqlite3|better-sqlite3)$)/.test(file);
const sqlPattern = /\b(?:select\s+(?:distinct\s+)?[\w("*]|insert\s+(?:or\s+\w+\s+)?into\s+|update\s+\w+\s+set\b|delete\s+from\s+|(?:create|drop|alter)\s+(?:unique\s+)?(?:table|index|trigger|view)\s+|pragma\s+\w+)/i;

function findCycles(adjacency) {
  let serial = 0;
  const indices = new Map(), low = new Map(), stack = [], onStack = new Set();
  const cycles = [];
  function visit(node) {
    indices.set(node, serial); low.set(node, serial++); stack.push(node); onStack.add(node);
    for (const target of adjacency.get(node) ?? []) {
      if (!indices.has(target)) { visit(target); low.set(node, Math.min(low.get(node), low.get(target))); }
      else if (onStack.has(target)) low.set(node, Math.min(low.get(node), indices.get(target)));
    }
    if (low.get(node) !== indices.get(node)) return;
    const component = [];
    let member;
    do { member = stack.pop(); onStack.delete(member); component.push(member); } while (member !== node);
    if (component.length > 1 || adjacency.get(node)?.has(node)) {
      component.sort();
      cycles.push(component);
    }
  }
  for (const node of adjacency.keys()) if (!indices.has(node)) visit(node);
  return cycles;
}

export function productionFile(file) {
  return /\.[cm]?ts$/.test(file) && !/\.d\.[cm]?ts$/.test(file) &&
    !/(?:^|\/)(?:tests|__tests__|fixtures)(?:\/|$)/.test(file) && !/\.(?:test|spec)\.[cm]?ts$/.test(file);
}

export function readSources(root = process.cwd()) {
  const files = new Map();
  function walk(folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      const name = normalize(relative(root, full));
      if (entry.isDirectory()) {
        if (!['tests', '__tests__', 'fixtures'].includes(entry.name)) walk(full);
      } else if (productionFile(name)) files.set(name, readFileSync(full, 'utf8'));
    }
  }
  for (const folder of [apiRoot, webRoot]) walk(resolve(root, folder));
  return files;
}

function parseModule(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const references = [];
  const locals = new Map();
  const exports = new Map();
  const stars = [];
  const sql = [];
  const addReference = (node, specifier, names = null) => {
    const ref = { node, specifier, names };
    references.push(ref);
    return ref;
  };
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const bindings = statement.importClause?.namedBindings;
      const names = [];
      if (statement.importClause?.name) names.push({ imported: 'default', local: statement.importClause.name.text });
      if (bindings && ts.isNamedImports(bindings)) {
        for (const item of bindings.elements) names.push({ imported: (item.propertyName ?? item.name).text, local: item.name.text });
      }
      const ref = addReference(statement, statement.moduleSpecifier.text, bindings && ts.isNamespaceImport(bindings) ? null : names);
      if (bindings && ts.isNamespaceImport(bindings)) locals.set(bindings.name.text, { ref, imported: '*' });
      for (const name of names) locals.set(name.local, { ref, imported: name.imported });
    }
    if (ts.isExportDeclaration(statement)) {
      const target = statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
        ? statement.moduleSpecifier.text : undefined;
      const clause = statement.exportClause;
      const ref = target ? addReference(statement, target,
        clause && ts.isNamedExports(clause) ? clause.elements.map(item => ({ imported: (item.propertyName ?? item.name).text })) : null) : undefined;
      if (!clause && ref) stars.push(ref);
      if (clause && ts.isNamedExports(clause)) {
        for (const item of clause.elements) exports.set(item.name.text, {
          ref, imported: (item.propertyName ?? item.name).text,
        });
      }
      if (clause && ts.isNamespaceExport(clause) && ref) exports.set(clause.name.text, { ref, imported: '*' });
    }
    if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      // `export default ImportedName` forwards the imported symbol, not a new declaration.
      exports.set('default', ts.isIdentifier(statement.expression)
        ? { imported: statement.expression.text } : { own: true });
    }
    if (statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
      if (statement.name && ts.isIdentifier(statement.name)) exports.set(statement.name.text, { own: true });
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations)
          if (ts.isIdentifier(declaration.name)) exports.set(declaration.name.text, { own: true });
      }
      if (statement.modifiers.some(modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword)) exports.set('default', { own: true });
    }
    if (ts.isImportEqualsDeclaration(statement) && ts.isExternalModuleReference(statement.moduleReference)) {
      const expression = statement.moduleReference.expression;
      if (expression && ts.isStringLiteral(expression)) {
        const ref = addReference(statement, expression.text);
        locals.set(statement.name.text, { ref, imported: '*' });
      }
    }
  }
  function visit(node) {
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal))
      addReference(node, node.argument.literal.text);
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteralLike(argument)) addReference(node, argument.text);
    }
    if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && sqlPattern.test(node.text)) sql.push(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return { source, references, locals, exports, stars, sql };
}

/** Analyze real TypeScript import/export edges, including aliases and re-export barrels. */
export function analyzeSources(input) {
  const sources = new Map([...input].map(([file, text]) => [normalize(file), text]).filter(([file]) => productionFile(file)));
  const modules = new Map([...sources].map(([file, text]) => [file, parseModule(file, text)]));
  const problems = [];
  const graph = new Map([...modules.keys()].map(file => [file, new Set()]));
  function report(file, node, code, message) {
    const line = modules.get(file).source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    problems.push({ file, line, code, message });
  }
  function resolveTarget(file, specifier) {
    if (!specifier.startsWith('.')) return specifier;
    const base = posix.normalize(posix.join(posix.dirname(file), specifier));
    const noJs = base.replace(/\.[cm]?js$/, '');
    return [base, noJs + '.ts', noJs + '.mts', noJs + '.cts', posix.join(base, 'index.ts')].find(candidate => modules.has(candidate)) ?? base;
  }
  function exportedOrigins(file, name, seen = new Set()) {
    const key = file + ':' + name;
    if (seen.has(key) || !modules.has(file)) return [];
    seen = new Set([...seen, key]);
    const mod = modules.get(file);
    if (name === '*') return [...new Set([
      file,
      ...[...mod.exports.keys()].flatMap(exportedName => exportedOrigins(file, exportedName, seen)),
      ...mod.stars.flatMap(ref => exportedOrigins(resolveTarget(file, ref.specifier), '*', seen)),
    ])];
    const binding = mod.exports.get(name);
    if (binding?.own) return [file];
    const target = binding?.ref ? binding : binding ? mod.locals.get(binding.imported) : undefined;
    if (target?.ref) return exportedOrigins(resolveTarget(file, target.ref.specifier), target.imported, seen);
    return [...new Set(mod.stars.flatMap(ref => exportedOrigins(resolveTarget(file, ref.specifier), name, seen)))];
  }
  for (const [file, mod] of modules) {
    const basename = posix.basename(file);
    if (genericBucketFiles.has(basename))
      problems.push({ file, line: 1, code: 'generic-bucket-filename', message: 'Use a specific responsibility name instead of a generic bucket filename.' });
    const controller = file.startsWith(apiRoot) && /(?:\/controllers\/|\.controller\.ts$)/.test(file);
    const service = file.startsWith(apiRoot) && /(?:\/services\/|\.service\.ts$)/.test(file) && Boolean(feature(file));
    for (const ref of mod.references) {
      const target = resolveTarget(file, ref.specifier);
      if (modules.has(target)) graph.get(file).add(target);
      const origins = ref.names === null ? exportedOrigins(target, '*') : ref.names.flatMap(name => exportedOrigins(target, name.imported));
      const targets = [...new Set([target, ...origins])];
      if (file.startsWith(apiRoot + 'common/') && targets.some(path => feature(path)))
        report(file, ref.node, 'api-common-feature', 'Common code must not depend on a feature module, including types and re-exports.');
      if (file.startsWith(apiRoot + 'common/') && targets.some(path => path.startsWith(apiRoot + 'infrastructure/')))
        report(file, ref.node, 'api-common-infrastructure', 'Common code must not depend on infrastructure modules.');
      if (feature(file) && targets.some(path => feature(path) && feature(path) !== feature(file) && repository(path)))
        report(file, ref.node, 'api-cross-repository', 'Use the owning feature service instead of importing another feature repository.');
      if (feature(file) && targets.some(path => feature(path) && feature(path) !== feature(file) && featureInternal(path)))
        report(file, ref.node, 'api-cross-internal', 'Use the owning feature public service, DTO, or types instead of importing internal utils, adapters, or controllers.');
      if (feature(file) && targets.some(path => feature(path) && feature(path) !== feature(file) && dtoFile(path)))
        report(file, ref.node, 'api-cross-dto', 'Keep DTO schemas private to the owning module; share service contracts or public types instead.');
      if ((controller || service) && targets.some(database))
        report(file, ref.node, 'api-direct-database', 'Access persistence through the owning repository.');
      if (controller && targets.some(repository))
        report(file, ref.node, 'api-controller-repository', 'Controllers delegate persistence to services.');
      if ((controller || service) && ref.names?.some(name => name.imported === 'DatabaseService' || (controller && name.imported.endsWith('Repository'))))
        report(file, ref.node, 'api-persistence-symbol', 'Persistence symbols do not belong in this layer.');
      if (file.startsWith(webRoot + 'shared/') && targets.some(path => path.startsWith(webRoot) && !path.startsWith(webRoot + 'shared/')))
        report(file, ref.node, 'web-shared-feature', 'Web shared code must not import application or feature code.');
      if (webFeature(file) && webFeature(target) && webFeature(file) !== webFeature(target) && !target.endsWith('/index.ts'))
        report(file, ref.node, 'web-feature-private', 'Compose features in app code; a cross-feature dependency must use an explicit public index.ts gateway.');
      if (webFeature(file) && (target === webRoot + 'app.ts' || target.startsWith(webRoot + 'app/')))
        report(file, ref.node, 'web-feature-app', 'Features must not import the application composition layer.');
    }
    if (controller || service)
      for (const node of mod.sql) report(file, node, 'api-inline-sql', 'Move SQL statements into the owning repository.');
  }
  for (const component of findCycles(graph))
    problems.push({ file: component[0], line: 1, code: 'import-cycle', message: 'Import cycle among: ' + component.join(', ') });

  const moduleGraph = new Map();
  const featureGraph = new Map();
  const addBoundaryEdge = (boundaryGraph, from, to) => {
    if (!from || !to || from === to) return;
    if (!boundaryGraph.has(from)) boundaryGraph.set(from, new Set());
    if (!boundaryGraph.has(to)) boundaryGraph.set(to, new Set());
    boundaryGraph.get(from).add(to);
  };
  for (const [file, targets] of graph) {
    for (const target of targets) {
      addBoundaryEdge(moduleGraph, feature(file), feature(target));
      addBoundaryEdge(featureGraph, webFeature(file), webFeature(target));
    }
  }
  for (const component of findCycles(moduleGraph))
    problems.push({ file: `${apiRoot}modules/${component[0]}`, line: 1, code: 'api-module-cycle', message: 'Module dependency cycle among: ' + component.join(', ') });
  for (const component of findCycles(featureGraph))
    problems.push({ file: `${webRoot}features/${component[0]}`, line: 1, code: 'web-feature-cycle', message: 'Web feature dependency cycle among: ' + component.join(', ') });
  return problems.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.code.localeCompare(b.code));
}

export const scanProject = (root = process.cwd()) => analyzeSources(readSources(root));
