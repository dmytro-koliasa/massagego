import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { logRouteError } from "@/lib/http/route-error";
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
function routes(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? routes(file) : entry.name === "route.ts" ? [file] : [];
  });
}
describe("API logging boundary coverage", () => {
  it("requires every exported API method to use a known safe boundary", () => {
    const failures: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      for (const file of routes(path.join(process.cwd(), "src", "app", "api"))) {
        const source = readFileSync(file, "utf8");
        const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
        const check = (name: string, node: ts.Node) => {
          if (!methods.has(name)) return;
          let call: ts.CallExpression | undefined;
          const visit = (child: ts.Node) => {
            if (!call && ts.isCallExpression(child) && ts.isIdentifier(child.expression) && child.expression.text === "withSafeRoute") call = child;
            ts.forEachChild(child, visit);
          };
          visit(node);
          if (!call || !ts.isStringLiteral(call.arguments[0])) { failures.push(`${file}: ${name} has no fixed safe boundary`); return; }
          logRouteError(call.arguments[0].text, new Error());
          const payload = spy.mock.calls.at(-1)?.[1] as { operation?: string } | undefined;
          if (payload?.operation === "unknown") failures.push(`${file}: ${name} operation is not allowed`);
        };
        for (const item of ast.statements) {
          if (ts.isFunctionDeclaration(item) && item.name && item.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) check(item.name.text, item);
          if (ts.isVariableStatement(item) && item.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) for (const declaration of item.declarationList.declarations) if (ts.isIdentifier(declaration.name)) check(declaration.name.text, declaration);
          if (ts.isExportDeclaration(item) && item.exportClause && ts.isNamedExports(item.exportClause)) for (const element of item.exportClause.elements) if (methods.has(element.name.text)) failures.push(`${file}: re-exported method needs a boundary`);
        }
      }
      expect(failures).toEqual([]);
    } finally { spy.mockRestore(); }
  });
});
