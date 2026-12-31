import type { Model, ModelProperty, Type } from "@typespec/compiler";
import { SyntaxKind } from "../ast.ts";
import { getTsType, type TsType } from "../decorators.ts";
import { type DeclarationNode, type NamedType, propertyKey } from "../names.ts";
import type { Imports } from "./imports.ts";
import type { RenderedModule } from "./module.ts";
import type { Output } from "./output.ts";
import { unionOf, unmarked } from "./text.ts";
import type { TypeText } from "./type-text.ts";
import { hasProperty } from "./types.ts";

/** Private types that make TypeScript report what is wrong with the types of `@tsType`. */
export class Assertions {
  readonly #module: RenderedModule;
  readonly #imports: Imports;
  readonly #types: TypeText;
  readonly #output: Output;
  /** Pairs of types, where the first one has to be a subset of the second one. */
  readonly #checks: string[] = [];

  constructor(module: RenderedModule, imports: Imports, types: TypeText) {
    this.#module = module;
    this.#imports = imports;
    this.#types = types;
    this.#output = module.output;
  }

  write(): void {
    if (this.#checks.length === 0) return;
    const { names } = this.#module;
    const subset = names.unique("Subset");
    this.#output.append(`type ${subset}<A extends B, B> = A;\n`);
    for (const check of this.#checks) {
      this.#output.write(`type ${names.unique("Check")} = ${subset}<${check}>;\n`);
    }
  }

  /**
   * Requires properties to be compatible with those of the same name in `base`. TypeScript does
   * this for `extends`, but an intersection silently turns the property into `never`.
   */
  checkOverrides(base: Model, properties: ModelProperty[], model: Model): void {
    for (const property of properties) {
      // What a type of `@tsType` contains is only known to TypeScript.
      if (!getTsType(this.#module.program, base) && !hasProperty(base, property.name)) continue;
      const helper = this.#module.helper("Inherited");
      const name = this.#types.propertyName(property);
      // Not nested in the marks of the property type, which would put the error there.
      const own = unmarked(`{ ${propertyKey(name)}: ${this.#types.propertyText(property, [])} }`);
      const node = property.node?.kind === SyntaxKind.ModelProperty ? property.node.id : undefined;
      const origin =
        (node && this.#output.spanOf(node)) ??
        this.#output.spanOf((model.node as DeclarationNode).id);
      const inherited = `${helper}<${this.#types.baseName(base, [])}, ${JSON.stringify(name)}>`;
      this.#checks.push(`${this.#output.mark(own, origin)}, ${inherited}`);
    }
  }

  /**
   * Requires an enum or a union of literals to have the same values as the TypeScript type.
   * Comparing them as strings makes this work for TypeScript enums too.
   */
  checkLiterals(type: NamedType, tsType: TsType): void {
    const literals = this.#literals(type);
    if (!literals) return;
    const actual = `\`\${${this.#imports.tsType(tsType)}}\``;
    const expected = [...literals].map(([value, node]) => {
      const text = JSON.stringify(value);
      return { marked: this.#output.mark(text, node && this.#output.spanOf(node)), text };
    });
    for (const { marked } of expected) this.#checks.push(`${marked}, ${actual}`);
    const { id } = type.node as DeclarationNode;
    // Not nested in the marks of the expression, which would put the error there.
    const all = this.#output.mark(unmarked(actual), { end: id.end, pos: id.pos });
    this.#checks.push(`${all}, ${unionOf(expected.map(({ text }) => text))}`);
  }

  /** The values of `type` as strings and where they are written, if it only has literal values. */
  #literals(type: Type): Map<string, Type> | undefined {
    switch (type.kind) {
      case "String":
      case "Boolean":
        return new Map([[String(type.value), type]]);
      case "Number":
        return new Map([[type.valueAsString, type]]);
      case "EnumMember":
        return new Map([[String(this.#types.memberValue(type)), type]]);
      case "Enum":
      case "Union": {
        const all = new Map<string, Type>();
        const members = type.kind === "Enum" ? type.members : type.variants;
        for (const member of members.values()) {
          const literals = this.#literals(member.kind === "UnionVariant" ? member.type : member);
          if (!literals) return undefined;
          for (const value of literals.keys()) all.set(value, member);
        }
        return all;
      }
      default:
        return undefined;
    }
  }
}
