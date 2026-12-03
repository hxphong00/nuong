import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export function collectSymbols(filename, content) {
  const source = ts.createSourceFile(filename, content, ts.ScriptTarget.Latest, true);
  const symbols = [];
  function visit(node) {
    const named = ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) ||
      ts.isMethodDeclaration(node) || (ts.isVariableDeclaration(node) &&
        (node.parent?.parent?.parent === source || (node.initializer &&
          (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)))));
    if (named && node.name) {
      const value = ts.isVariableDeclaration(node) ? node.initializer : node;
      const body = value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value) ||
        ts.isFunctionDeclaration(value) || ts.isMethodDeclaration(value)) ? value.body : undefined;
      const position = source.getLineAndCharacterOfPosition(node.getStart(source));
      const scanner = body ? ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, body.getText(source)) : null;
      const tokens = [];
      const normalizedTokens = [];
      const identifierIds = new Map();
      if (scanner) {
        let kind;
        while ((kind = scanner.scan()) !== ts.SyntaxKind.EndOfFileToken) {
          const text = scanner.getTokenText();
          tokens.push(text);
          if (kind === ts.SyntaxKind.Identifier) {
            let slot = identifierIds.get(text);
            if (!slot) { slot = `$v${identifierIds.size}`; identifierIds.set(text, slot); }
            normalizedTokens.push(slot);
          } else if (kind === ts.SyntaxKind.StringLiteral || kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral) {
            normalizedTokens.push("$STR");
          } else if (kind === ts.SyntaxKind.NumericLiteral) {
            normalizedTokens.push("$NUM");
          } else {
            normalizedTokens.push(text);
          }
        }
      }
      symbols.push({ file: filename, line: position.line + 1, name: node.name.getText(source), tokens, normalizedTokens });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return symbols;
}

export function exactDuplicateCandidates(symbols) {
  const groups = new Map();
  for (const symbol of symbols) {
    // Tiny accessors/literals produce noise; this is an advisory search, not a quality gate.
    if (symbol.tokens.length < 30) continue;
    const key = JSON.stringify(symbol.tokens);
    const matches = groups.get(key) || [];
    matches.push(symbol);
    groups.set(key, matches);
  }
  return [...groups.values()].filter(group => group.length > 1);
}

/** Detect Type-2 structural clone candidates where locals or literals were renamed. */
export function similarDuplicateCandidates(symbols) {
  const exactKeys = new Set(
    exactDuplicateCandidates(symbols).map(group => JSON.stringify(group[0].normalizedTokens)),
  );
  const groups = new Map();
  for (const symbol of symbols) {
    if (symbol.normalizedTokens.length < 35) continue;
    const key = JSON.stringify(symbol.normalizedTokens);
    if (exactKeys.has(key)) continue;
    const matches = groups.get(key) || [];
    matches.push(symbol);
    groups.set(key, matches);
  }
  return [...groups.values()].filter(group => group.length > 1);
}

const entryFiles = new Set([
  "apps/api/src/main.ts",
  "apps/api/src/printer.ts",
  "apps/api/src/app.module.ts",
  "apps/web/src/app/bootstrap.ts",
]);

/** Find exported declarations in production sources with no importer in production or tests. */
export function unusedExportCandidates(fileContents, consumerContents = fileContents) {
  const files = new Map([...fileContents].map(([file, text]) => [file.replaceAll("\\", "/"), text]));
  const consumers = new Map([...consumerContents].map(([file, text]) => [file.replaceAll("\\", "/"), text]));
  const exportsList = [];
  const usedByFile = new Map([...files.keys()].map(file => [file, new Set()]));
  const resolveImport = (fromFile, specifier) => {
    if (!specifier.startsWith(".")) return null;
    const base = posix.normalize(posix.join(posix.dirname(fromFile), specifier)).replace(/\.[cm]?js$/, "");
    return [base + ".ts", base + ".mts", posix.join(base, "index.ts")].find(candidate => files.has(candidate)) ?? null;
  };
  const markUsed = (target, name) => {
    if (target && usedByFile.has(target)) usedByFile.get(target).add(name);
  };

  for (const [file, content] of consumers) {
    const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
    for (const stmt of source.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const target = resolveImport(file, stmt.moduleSpecifier.text);
        const bindings = stmt.importClause?.namedBindings;
        if (stmt.importClause?.name) markUsed(target, "default");
        if (bindings && ts.isNamespaceImport(bindings)) markUsed(target, "*");
        if (bindings && ts.isNamedImports(bindings)) {
          for (const el of bindings.elements) markUsed(target, (el.propertyName ?? el.name).text);
        }
      } else if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const target = resolveImport(file, stmt.moduleSpecifier.text);
        if (!stmt.exportClause) markUsed(target, "*");
        else if (ts.isNamedExports(stmt.exportClause)) {
          for (const el of stmt.exportClause.elements) markUsed(target, (el.propertyName ?? el.name).text);
        }
      }
    }
  }

  for (const [file, content] of files) {
    if (entryFiles.has(file)) continue;
    const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
    for (const stmt of source.statements) {
      const isExported = stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
      const isDefault = stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword);
      const lineOf = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      if (isExported) {
        if (isDefault) exportsList.push({ file, line: lineOf(stmt), name: "default" });
        else if (stmt.name && ts.isIdentifier(stmt.name)) exportsList.push({ file, line: lineOf(stmt), name: stmt.name.text });
        else if (ts.isVariableStatement(stmt)) {
          for (const decl of stmt.declarationList.declarations) {
            if (ts.isIdentifier(decl.name)) exportsList.push({ file, line: lineOf(decl), name: decl.name.text });
          }
        }
      } else if (ts.isExportDeclaration(stmt) && !stmt.moduleSpecifier && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
        for (const el of stmt.exportClause.elements) exportsList.push({ file, line: lineOf(el), name: el.name.text });
      }
    }
  }
  return exportsList.filter(item => {
    const used = usedByFile.get(item.file);
    return !used.has("*") && !used.has(item.name);
  });
}

function sourceFiles(directory, includeTests = false) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (["node_modules", "dist"].includes(entry.name)) return [];
    if (!includeTests && ["tests", "__tests__"].includes(entry.name)) return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path, includeTests) : path.endsWith(".ts") && (includeTests || !path.endsWith(".test.ts")) ? [path] : [];
  });
}

export function run(args, root = resolve(fileURLToPath(new URL("../", import.meta.url)))) {
  const duplicates = args.includes("--duplicates");
  const similar = args.includes("--similar");
  const unused = args.includes("--unused");
  const all = args.includes("--all");
  const query = args.filter(arg => !arg.startsWith("--")).join(" ").toLocaleLowerCase();
  if (!query && !duplicates && !similar && !unused && !all) {
    console.log("Dùng: npm run find:reuse -- <từ-khóa> | --all | --duplicates | --similar | --unused");
    return;
  }
  const fileContents = new Map(
    ["apps/api/src", "apps/web/src"]
      .flatMap(directory => sourceFiles(join(root, directory)))
      .map(file => [relative(root, file).replaceAll("\\", "/"), readFileSync(file, "utf8")]),
  );
  const label = symbol => `${symbol.file}:${symbol.line}  ${symbol.name}`;
  if (unused) {
    const allTsContents = new Map(
      ["apps/api/src", "apps/web/src"]
        .flatMap(directory => sourceFiles(join(root, directory), true))
        .map(file => [relative(root, file).replaceAll("\\", "/"), readFileSync(file, "utf8")]),
    );
    const candidates = unusedExportCandidates(fileContents, allTsContents);
    console.log(`Export chưa thấy importer trong production hay tests: ${candidates.length} mục.`);
    for (const item of candidates) console.log(label(item));
    return;
  }
  const symbols = [...fileContents].flatMap(([file, text]) => collectSymbols(file, text));
  if (duplicates) {
    const groups = exactDuplicateCandidates(symbols);
    console.log(`Ứng viên trùng thân hàm sau bỏ khoảng trắng/comment: ${groups.length} nhóm.`);
    for (const group of groups) console.log(group.map(label).join("\n") + "\n");
    console.log("Chỉ là gợi ý đọc/review; không tự gom hàm có nghiệp vụ khác nhau.");
  } else if (similar) {
    const groups = similarDuplicateCandidates(symbols);
    console.log(`Ứng viên gần giống cấu trúc (Type-2 AST clone): ${groups.length} nhóm.`);
    for (const group of groups) console.log(group.map(label).join("\n") + "\n");
    console.log("Chỉ là gợi ý đọc/review; kiểm tra ngữ nghĩa và hợp đồng trước khi tách shared/common.");
  } else {
    const matches = all ? symbols : symbols.filter(symbol => `${symbol.file} ${symbol.name}`.toLocaleLowerCase().includes(query));
    console.log(matches.map(label).join("\n") || "Chưa thấy symbol khớp. Tiếp tục dùng rg theo endpoint, dữ liệu và từ đồng nghĩa; đây không phải bằng chứng chức năng chưa có.");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(process.argv.slice(2));
