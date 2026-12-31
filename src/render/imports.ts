import { getDirectoryPath, getRelativePathFromDirectory, isPathAbsolute } from "@typespec/compiler";
import type { TsType } from "../decorators.ts";
import { importedName, tokenizeExpression } from "../expression.ts";
import type { ImportedName } from "../names.ts";
import type { RenderedModule } from "./module.ts";
import type { Output, Span } from "./output.ts";

/** What a generated module imports, from other `.tsp` files and for `@tsType`. */
export class Imports {
  readonly #module: RenderedModule;
  readonly #output: Output;
  /** Where imported names and module specifiers are written in `@tsType`. */
  readonly #origins = new Map<ImportedName | string, Span[]>();

  constructor(module: RenderedModule) {
    this.#module = module;
    this.#output = module.output;
  }

  /** The expression of `@tsType`, with its first name imported when it has a module. */
  tsType({ type, from, typeTarget, fromTarget }: TsType): string {
    const origin = this.#output.stringOrigin(typeTarget, type);
    const originOf = (index: number, length: number): Span | undefined =>
      origin?.exact ? { end: origin.pos + index + length, pos: origin.pos + index } : origin;
    const tokens = tokenizeExpression(type);
    const first = from === undefined ? undefined : importedName(type);
    let local = first?.text;
    if (from !== undefined && first) {
      const specifier = isPathAbsolute(from) ? this.specifier(from) : from;
      const imported = this.#module.names.import(specifier, first.text);
      local = imported.local;
      for (const token of tokens) {
        if (token.isName && token.text === first.text) {
          this.#addOrigin(imported, originOf(token.index, token.text.length));
        }
      }
      this.#addOrigin(specifier, fromTarget && this.#output.spanOf(fromTarget));
    }
    const expression = tokens
      .map(({ text, index, isName }) =>
        this.#output.mark(
          isName && text === first?.text ? local! : text,
          originOf(index, text.length),
        ),
      )
      .join("");
    // Function and conditional types cannot be a member of a union as they are.
    return tokens.some(({ text, isName }) => !isName && /=>|\?/.test(text))
      ? `(${expression})`
      : expression;
  }

  /** How this module refers to `file`. */
  specifier(file: string): string {
    const path = getRelativePathFromDirectory(getDirectoryPath(this.#module.file), file, false);
    return path.startsWith(".") ? path : `./${path}`;
  }

  #addOrigin(key: ImportedName | string, origin: Span | undefined): void {
    if (!origin) return;
    const origins = this.#origins.get(key) ?? [];
    if (!origins.some(({ pos }) => pos === origin.pos)) origins.push(origin);
    this.#origins.set(key, origins);
  }

  write(): void {
    for (const [specifier, names] of this.#module.names.imports) {
      const list = names.flatMap((imported) => {
        const { name, local } = imported;
        const [first, ...others] = this.#origins.get(imported) ?? [];
        if (name === local) return this.#output.mark(name, first);
        return [
          `${this.#output.mark(name, first)} as ${local}`,
          // An alias hides the original name where it is used. Importing it again for every other
          // place in the `.tsp` file makes a rename reach all of them.
          ...others.map(
            (origin) => `${this.#output.mark(name, origin)} as ${this.#module.names.unique(name)}`,
          ),
        ];
      });
      const from = this.#output.mark(JSON.stringify(specifier), this.#origins.get(specifier)?.[0]);
      this.#output.write(`import type { ${list.join(", ")} } from ${from};\n`);
    }
  }
}
