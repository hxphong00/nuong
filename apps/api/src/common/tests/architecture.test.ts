import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const sourceRoot = resolve("apps/api/src");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory())
      return entry.name === "tests" ? [] : sourceFiles(file);
    return file.endsWith(".ts") && !file.endsWith(".test.ts") ? [file] : [];
  });
}

function violations(filename: string, content: string): string[] {
  const problems: string[] = [];
  const modulePath = relative(sourceRoot, filename).split(/[\\/]/);
  const isController =
    modulePath.includes("controllers") || filename.endsWith(".controller.ts");
  const isService =
    modulePath.includes("services") || filename.endsWith(".service.ts");
  if (!isController && !isService) return problems;
  const source = ts.createSourceFile(
    filename,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  function report(node: ts.Node, message: string) {
    const position = source.getLineAndCharacterOfPosition(
      node.getStart(source),
    );
    problems.push(
      relative(sourceRoot, filename) +
        ":" +
        (position.line + 1) +
        " " +
        message,
    );
  }
  function checkImport(node: ts.Node, target: string) {
    if (
      /(?:^|\/)(database\.service|node:sqlite|better-sqlite3|sqlite3)(?:$|\.js$)/.test(
        target,
      )
    )
      report(node, "Access the database through a repository.");
    if (
      isController &&
      /(?:^|\/)(?:repositories(?:\/|$)|[^/]+\.repository(?:\.js)?$)/.test(
        target,
      )
    )
      report(node, "Delegate controller actions to a service.");
  }
  function visit(node: ts.Node) {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      checkImport(node, node.moduleSpecifier.text);
      const imports = node.importClause?.namedBindings;
      if (imports && ts.isNamedImports(imports)) {
        for (const name of imports.elements) {
          const original = (name.propertyName ?? name.name).text;
          if (
            original === "DatabaseService" ||
            (isController && original.endsWith("Repository"))
          )
            report(name, "Invalid dependency for this layer.");
        }
      }
    }
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === "require"))
    ) {
      const target = node.arguments[0];
      if (target && ts.isStringLiteral(target)) checkImport(node, target.text);
    }
    if (
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const sql =
        /\b(?:select\s+(?:distinct\s+)?[\w("*]|insert\s+(?:or\s+\w+\s+)?into\s+|update\s+\w+\s+set\b|delete\s+from\s+|(?:create|drop|alter)\s+(?:unique\s+)?(?:table|index|trigger|view)\s+|pragma\s+\w+)/i;
      if (sql.test(node.text))
        report(node, "Move SQL to the owning repository.");
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return problems;
}

test("domain services and controllers keep persistence behind repositories", () => {
  const files = sourceFiles(join(sourceRoot, "modules"));
  assert.ok(
    files.some((f) => f.endsWith(".service.ts")),
    "Expected feature services",
  );
  assert.ok(
    files.some((f) => f.endsWith(".controller.ts")),
    "Expected feature controllers",
  );
  assert.deepEqual(
    files.flatMap((f) => violations(f, readFileSync(f, "utf8"))),
    [],
  );
  assert.deepEqual(
    readdirSync(sourceRoot).filter((f) => f.endsWith(".service.ts")),
    [],
    "Move flat application services into feature or infrastructure modules.",
  );
});

test("boundary checks recognize SQL templates, aliased database imports and controller repository imports", () => {
  const service = join(
    sourceRoot,
    "modules/example/services/example.service.ts",
  );
  const controller = join(
    sourceRoot,
    "modules/example/controllers/example.controller.ts",
  );
  for (const code of [
    'import { DatabaseService as Storage } from "../barrel";',
    'import Database from "node:sqlite";',
    "const statement = `UPDATE products SET name=${name}`;",
    'const statement = "SELECT * FROM orders";',
  ])
    assert.ok(violations(service, code).length > 0, code);
  assert.ok(
    violations(
      controller,
      'import { Repo } from "../repositories/catalog.repository";',
    ).length > 0,
  );
  assert.deepEqual(
    violations(
      service,
      'import { DiningService } from "../../dining/services/dining.service";',
    ),
    [],
  );
});

test("services used across feature modules are exported by their Nest module", () => {
  const files = sourceFiles(join(sourceRoot, "modules"));
  const exportsByModule = new Map<string, Set<string>>();
  const read = (f: string) =>
    ts.createSourceFile(
      f,
      readFileSync(f, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
  const feature = (f: string) =>
    relative(join(sourceRoot, "modules"), f).split(/[\\/]/)[0];
  for (const file of files.filter((f) => f.endsWith(".module.ts"))) {
    const exported = new Set<string>();
    const source = read(file);
    function visit(node: ts.Node) {
      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText(source) === "exports" &&
        ts.isArrayLiteralExpression(node.initializer)
      ) {
        for (const value of node.initializer.elements)
          if (ts.isIdentifier(value)) exported.add(value.text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    exportsByModule.set(feature(file), exported);
  }
  const problems: string[] = [];
  for (const file of files) {
    for (const statement of read(file).statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      )
        continue;
      const target = statement.moduleSpecifier.text;
      if (
        !target.startsWith(".") ||
        !target.endsWith(".service") ||
        statement.importClause?.isTypeOnly
      )
        continue;
      const importedFeature = feature(resolve(file, "..", target));
      if (
        !exportsByModule.has(importedFeature) ||
        importedFeature === feature(file)
      )
        continue;
      const names = statement.importClause?.namedBindings;
      if (!names || !ts.isNamedImports(names)) continue;
      for (const entry of names.elements) {
        const name = (entry.propertyName ?? entry.name).text;
        if (
          !entry.isTypeOnly &&
          name.endsWith("Service") &&
          !exportsByModule.get(importedFeature)!.has(name)
        ) {
          problems.push(
            relative(sourceRoot, file) +
              " imports an unexported provider " +
              name,
          );
        }
      }
    }
  }
  assert.deepEqual(problems, []);
});
