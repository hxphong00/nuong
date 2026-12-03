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

// Import boundaries, SQL placement and cycles are checked by the reusable
// scripts/architecture/checker.mjs gate and its source-level fixture tests.
test("application services stay inside feature or infrastructure modules", () => {
  assert.deepEqual(
    readdirSync(sourceRoot).filter((f) => f.endsWith(".service.ts")),
    [],
    "Move flat application services into feature or infrastructure modules.",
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
