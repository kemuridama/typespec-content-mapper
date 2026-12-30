/** Names that are part of the type syntax, so never the name of an import. */
const SYNTAX_NAMES = new Set(
  [
    "any bigint boolean extends false infer is keyof never null number object readonly string",
    "symbol true typeof undefined unique unknown void",
  ].flatMap((line) => line.split(" ")),
);

export interface ExpressionToken {
  text: string;
  index: number;
  /** Whether this is a name that is looked up in scope, rather than a string or a property. */
  isName: boolean;
}

/** Splits a TypeScript type expression into names and everything in between. */
export function tokenizeExpression(expression: string): ExpressionToken[] {
  const pattern =
    /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|(?<!\.\s*)[\p{ID_Start}$_][\p{ID_Continue}$]*/gu;
  const tokens: ExpressionToken[] = [];
  let end = 0;
  const push = (text: string, index: number, isName: boolean) => {
    if (text) tokens.push({ text, index, isName });
  };
  for (const { 0: text, index } of expression.matchAll(pattern)) {
    push(expression.slice(end, index), end, false);
    push(text, index, !/^['"]/.test(text) && !SYNTAX_NAMES.has(text));
    end = index + text.length;
  }
  push(expression.slice(end), end, false);
  return tokens;
}

/** The name to import for an expression: the first one in it. */
export function importedName(expression: string): ExpressionToken | undefined {
  return tokenizeExpression(expression).find((token) => token.isName);
}
