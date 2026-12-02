// Finds `for (x of found)` and `found.forEach` that assert, where `found` can be empty and nothing shows it was not:
// no `expect` on the list before the loop, and no `toBeGreaterThan` count after it. getAllBy* throws on nothing, so it
// is not "can be empty".
import ts from "typescript";

const CAN_BE_EMPTY = /querySelectorAll|queryAllBy|\.all\(\)|readdirSync|matchAll|\.filter\(|\.slice\(|evaluateAll|allTextContents|allInnerTexts/;

export function unguardedLoops(code: string): string[] {
  const source = ts.createSourceFile("t.tsx", code, ts.ScriptTarget.Latest, true);
  const made = new Map<string, string>();
  const found: string[] = [];

  /** The first word of `await a.b().c` is `a`. */
  const rootOf = (list: ts.Node) => {
    while (ts.isAwaitExpression(list) || ts.isCallExpression(list) || ts.isPropertyAccessExpression(list)) list = list.expression;
    return list;
  };
  const canBeEmpty = (list: ts.Expression) => {
    // A literal list narrowed in place is still known by sight.
    const root = rootOf(list);
    return !ts.isArrayLiteralExpression(root) && CAN_BE_EMPTY.test(`${list.getText()} ${made.get(root.getText()) ?? ""}`);
  };
  // A loop that declares tests is not itself a test.
  const asserts = (body: ts.Node) => /\bexpect\(/.test(body.getText()) && !/\b(it|test)\(/.test(body.getText());
  const held = (loop: ts.Node, list: ts.Expression) => {
    const word = rootOf(list).getText().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const name = new RegExp(`(?<![\\w$])${word}(?![\\w$])`);
    let scope = loop.parent;
    while (scope.parent && !ts.isFunctionLike(scope)) {
      // The inner loop of a pairwise walk, `for (b of a.slice(i + 1))`: the outer loop is the one judged.
      if (ts.isForOfStatement(scope) && name.test(scope.expression.getText())) return true;
      scope = scope.parent;
    }
    const text = scope.getText();
    const before = text.slice(0, loop.getStart() - scope.getStart());
    const after = text.slice(loop.end - scope.getStart());
    return before.split("expect(").slice(1).some((part) => name.test(part.split(";")[0])) || after.includes(".toBeGreaterThan(");
  };

  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name)) made.set(node.name.text, node.initializer.getText());
    let list: ts.Expression | undefined;
    let body: ts.Node | undefined;
    if (ts.isForOfStatement(node)) [list, body] = [node.expression, node.statement];
    else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "forEach") {
      [list, body] = [node.expression.expression, node.arguments[0]];
    }
    if (list && body && canBeEmpty(list) && asserts(body) && !held(node, list)) found.push(list.getText().replace(/\s+/g, " "));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
