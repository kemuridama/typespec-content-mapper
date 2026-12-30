import {
  getDirectoryPath,
  getDiscriminatedUnion,
  getDoc,
  getEncode,
  getRelativePathFromDirectory,
  getSourceLocation,
  isNeverType,
  isStdNamespace,
  isTemplateDeclarationOrInstance,
  normalizePath,
  resolveEncodedEnumMemberValue,
  resolveEncodedName,
  type EncodeData,
  type Enum,
  type Model,
  type ModelProperty,
  type Program,
  type Scalar,
  type Type,
  type Union,
} from "@typespec/compiler";
import { MappedCodeBuilder, stringIndexToPosition, type PositionEncoding } from "ts-content-mapper";
import { SyntaxKind, type IdentifierNode } from "./ast.ts";
import {
  declarationPath,
  fileItems,
  ModuleNames,
  propertyKey,
  tsName,
  type DeclarationNode,
  type Item,
  type NamedType,
} from "./names.ts";

const JSON_MIME_TYPE = "application/json";

/** Built-in scalars, as they appear in JSON. Other built-in scalars derive from one of these. */
const SCALARS = new Map([
  ["string", "string"],
  ["boolean", "boolean"],
  ["numeric", "number"],
  ["bytes", "string"],
  ["plainDate", "string"],
  ["plainTime", "string"],
  ["utcDateTime", "string"],
  ["offsetDateTime", "string"],
  ["duration", "string"],
]);

/** The parts of a model that end up in one object type. */
interface ObjectShape {
  properties: ModelProperty[];
  /** Value type of additional properties. */
  additional?: Type;
  /** A base model that is exported under its own name. */
  base?: Model;
}

export interface RenderedFile {
  builder: MappedCodeBuilder;
  /** Converts an index in the `.tsp` text to the position encoding of the protocol. */
  position(index: number): number;
}

/** Renders the types declared in `file` as a TypeScript module. */
export function render(program: Program, file: string, encoding: PositionEncoding): RenderedFile {
  const renderer = new Renderer(program, file, encoding);
  renderer.render();
  const text = renderer.builder.originalText;
  return {
    builder: renderer.builder,
    position: (index) => stringIndexToPosition(text, index, encoding),
  };
}

class Renderer {
  readonly builder: MappedCodeBuilder;
  readonly #program: Program;
  readonly #file: string;
  readonly #source: string;
  readonly #items: Item[];
  readonly #names: ModuleNames;
  /** Types being written out in place, to notice recursion. */
  readonly #expanding = new Set<Type>();
  /** Module-private aliases, in the order they are requested. */
  readonly #aliases: { name: string; text: () => string }[] = [];
  /** Names of the aliases for types that contain themselves. */
  readonly #recursive = new Map<Type, string>();
  /** Names of the aliases for exported types that a nested namespace hides. */
  readonly #hidden = new Map<Type, string>();

  constructor(program: Program, file: string, encoding: PositionEncoding) {
    const script = program.sourceFiles.get(file)!;
    this.#program = program;
    this.#file = file;
    this.#source = script.file.text;
    this.#items = fileItems(script);
    this.#names = new ModuleNames(this.#items);
    this.builder = new MappedCodeBuilder(this.#source, { positionEncoding: encoding });
  }

  render(): void {
    this.#writeItems(this.#items, []);
    // Writing an alias can request more of them, which this loop also visits.
    for (const { name, text } of this.#aliases) {
      this.builder.append(`type ${name} = ${text()};\n`);
    }
    this.builder.append(this.#names.importStatements());
    this.builder.append("export {};\n");
  }

  #writeItems(items: Item[], scope: string[]): void {
    const indent = "  ".repeat(scope.length);
    for (const item of items) {
      if ("items" in item) {
        this.builder.append(`${indent}export namespace `);
        this.#writeName(item.node.id, tsName(item.node.id.sv));
        this.builder.append(" {\n");
        this.#writeItems(item.items, [...scope, tsName(item.node.id.sv)]);
        this.builder.append(`${indent}}\n`);
      } else {
        this.#writeDeclaration(item, scope, indent);
      }
    }
  }

  #writeDeclaration(node: DeclarationNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node) as NamedType;
    this.#writeDoc(type, indent);
    if (type.kind === "Model" && !elementType(type)) {
      this.builder.append(`${indent}export interface `);
      this.#writeName(node.id, tsName(node.id.sv));
      this.#writeInterfaceBody(type, scope, indent);
      return;
    }
    this.builder.append(`${indent}export type `);
    this.#writeName(node.id, tsName(node.id.sv));
    this.builder.append(` = ${this.#definition(type, scope)};\n`);
  }

  #writeInterfaceBody(model: Model, scope: string[], indent: string): void {
    const shape = this.#objectShape(model, true);
    if (shape.base) this.builder.append(` extends ${this.#text(shape.base, scope)}`);
    this.builder.append(" {\n");
    for (const property of shape.properties) {
      this.#writeDoc(property, `${indent}  `);
      this.builder.append(`${indent}  `);
      this.#writePropertyKey(property);
      this.builder.append(
        `${property.optional ? "?" : ""}: ${this.#propertyText(property, scope)};\n`,
      );
    }
    if (shape.additional) {
      this.builder.append(`${indent}  ${this.#indexSignature(shape, scope)};\n`);
    }
    this.builder.append(`${indent}}\n`);
  }

  #writeName(id: IdentifierNode, name: string): void {
    if (this.#source.slice(id.pos, id.end) === name) this.builder.appendVerbatim(id.pos, id.end);
    else this.builder.appendAlias(name, id.pos, id.end);
  }

  #writePropertyKey(property: ModelProperty): void {
    const key = this.#propertyKey(property);
    const { node } = property;
    // A property that comes from another file has no position in this one.
    if (node?.kind === SyntaxKind.ModelProperty && this.#fileOf(property) === this.#file) {
      this.#writeName(node.id, key);
    } else {
      this.builder.append(key);
    }
  }

  #writeDoc(type: Type, indent: string): void {
    const doc = getDoc(this.#program, type)?.trim().replaceAll("*/", "*\\/");
    if (!doc) return;
    const lines = doc.split(/\r?\n/);
    this.builder.append(
      lines.length === 1
        ? `${indent}/** ${doc} */\n`
        : `${indent}/**\n${lines.map((line) => `${indent} * ${line}`.trimEnd()).join("\n")}\n${indent} */\n`,
    );
  }

  /** How `type` is written where it is used: by name when it has one, or else in place. */
  #text(type: Type, scope: string[]): string {
    if (this.#isExported(type)) return this.#reference(type as NamedType, scope);
    return this.#definition(type, scope);
  }

  /** What `type` stands for, ignoring its own name. */
  #definition(type: Type, scope: string[]): string {
    switch (type.kind) {
      case "Model":
      case "Union":
        return this.#expand(type, scope);
      case "Scalar":
        return this.#scalar(type, scope);
      case "Enum":
        return this.#enum(type);
      case "EnumMember":
        return this.#literal(type);
      case "ModelProperty":
        return this.#propertyText(type, scope);
      case "UnionVariant":
        return this.#text(type.type, scope);
      case "Tuple":
        return `[${type.values.map((value) => this.#text(value, scope)).join(", ")}]`;
      case "String":
      case "Boolean":
        return JSON.stringify(type.value);
      case "Number":
        return type.valueAsString;
      case "StringTemplate":
        return type.stringValue === undefined ? "string" : JSON.stringify(type.stringValue);
      case "Intrinsic":
        // An error type is already reported as a TypeSpec error, so do not add more errors to it.
        return type.name === "ErrorType" ? "any" : type.name;
      default:
        return "unknown";
    }
  }

  /** Writes out a model or a union in place, falling back to an alias when it contains itself. */
  #expand(type: Model | Union, scope: string[]): string {
    const alias = this.#recursive.get(type);
    if (alias) return alias;
    const write = (from: string[]) => {
      this.#expanding.add(type);
      const text = type.kind === "Model" ? this.#model(type, from) : this.#union(type, from);
      this.#expanding.delete(type);
      return text;
    };
    if (this.#expanding.has(type)) {
      return this.#alias(this.#recursive, type, tsName(type.name || "Anonymous"), () => write([]));
    }
    const text = write(scope);
    return this.#recursive.get(type) ?? text;
  }

  #alias(names: Map<Type, string>, type: Type, base: string, text: () => string): string {
    const name = this.#names.unique(base);
    names.set(type, name);
    this.#aliases.push({ name, text });
    return name;
  }

  #model(model: Model, scope: string[]): string {
    const element = elementType(model);
    if (element) return arrayOf(this.#text(element, scope));
    const shape = this.#objectShape(model, false);
    const members = shape.properties.map(
      (property) =>
        `${this.#propertyKey(property)}${property.optional ? "?" : ""}: ${this.#propertyText(property, scope)}`,
    );
    if (shape.additional) members.push(this.#indexSignature(shape, scope));
    return members.length > 0 ? `{ ${members.join("; ")} }` : "{}";
  }

  #objectShape(model: Model, allowBase: boolean): ObjectShape {
    const additional = additionalType(model);
    const chain = [model];
    let base = model.baseModel;
    const isKept = (candidate: Model) =>
      // An index signature has to cover inherited properties too, so those models are flattened.
      allowBase && !additional && this.#isExported(candidate);
    while (base && !isKept(base)) {
      chain.unshift(base);
      base = base.baseModel;
    }
    const properties = new Map<string, ModelProperty>();
    for (const { properties: own } of chain) {
      for (const [name, property] of own) properties.set(name, property);
    }
    return {
      // `never` is how TypeSpec removes a property.
      properties: [...properties.values()].filter((property) => !isNeverType(property.type)),
      ...(additional && { additional }),
      ...(base && { base }),
    };
  }

  /** TypeScript requires the index signature to accept the declared properties as well. */
  #indexSignature(shape: ObjectShape, scope: string[]): string {
    const values = new Set([this.#text(shape.additional!, scope)]);
    for (const property of shape.properties) {
      values.add(this.#propertyText(property, scope));
      if (property.optional) values.add("undefined");
    }
    return `[key: string]: ${values.has("unknown") ? "unknown" : [...values].join(" | ")}`;
  }

  #union(union: Union, scope: string[]): string {
    const [discriminated] = getDiscriminatedUnion(this.#program, union);
    if (discriminated?.options.envelope === "object") {
      const { discriminatorPropertyName, envelopePropertyName } = discriminated.options;
      const envelope = (kind: string, value: Type) =>
        `{ ${propertyKey(discriminatorPropertyName)}: ${kind}; ${propertyKey(envelopePropertyName)}: ${this.#text(value, scope)} }`;
      const variants = [...discriminated.variants].map(([kind, value]) =>
        envelope(JSON.stringify(kind), value),
      );
      if (discriminated.defaultVariant) {
        variants.push(envelope("string", discriminated.defaultVariant));
      }
      return unionOf(variants);
    }
    return unionOf([...union.variants.values()].map(({ type }) => this.#text(type, scope)));
  }

  #scalar(scalar: Scalar, scope: string[]): string {
    for (let current: Scalar | undefined = scalar; current; current = current.baseScalar) {
      const encode = getEncode(this.#program, current);
      if (encode) return this.#text(encode.type, scope);
      const builtIn = isBuiltIn(current) && SCALARS.get(current.name);
      if (builtIn) return builtIn;
    }
    return "unknown";
  }

  #enum(type: Enum): string {
    return unionOf([...type.members.values()].map((member) => this.#literal(member)));
  }

  #literal(member: Type & { kind: "EnumMember" }): string {
    return JSON.stringify(resolveEncodedEnumMemberValue(this.#program, member, JSON_MIME_TYPE));
  }

  #propertyKey(property: ModelProperty): string {
    return propertyKey(resolveEncodedName(this.#program, property, JSON_MIME_TYPE));
  }

  #propertyText(property: ModelProperty, scope: string[]): string {
    const encode = getEncode(this.#program, property);
    return encode ? this.#encoded(property.type, encode, scope) : this.#text(property.type, scope);
  }

  /** `@encode` on a property applies to its value, but not to the likes of `null` next to it. */
  #encoded(type: Type, encode: EncodeData, scope: string[]): string {
    if (type.kind === "Union") {
      return unionOf([...type.variants.values()].map((v) => this.#encoded(v.type, encode, scope)));
    }
    const applies = type.kind === "Scalar" || (type.kind === "Model" && elementType(type));
    return this.#text(applies ? encode.type : type, scope);
  }

  #reference(type: NamedType, scope: string[]): string {
    const path = declarationPath(type.node as DeclarationNode);
    const file = this.#fileOf(type)!;
    if (file !== this.#file) {
      const [root, ...rest] = path;
      return [this.#names.import(this.#specifier(file), root!), ...rest].join(".");
    }
    return (
      this.#names.resolve(path, scope) ??
      this.#hidden.get(type) ??
      this.#alias(this.#hidden, type, path.at(-1)!, () => path.join("."))
    );
  }

  #specifier(file: string): string {
    const path = getRelativePathFromDirectory(getDirectoryPath(this.#file), file, false);
    return path.startsWith(".") ? path : `./${path}`;
  }

  /**
   * Whether `type` is exported from the module of its file. Types of libraries are not, so that
   * declaration files never point into `node_modules`.
   */
  #isExported(type: Type): boolean {
    if (!type.node || !isDeclaration(type.node.kind)) return false;
    if (isTemplateDeclarationOrInstance(type as NamedType)) return false;
    const { file } = getSourceLocation(type.node);
    return (
      normalizePath(file.path) === this.#file ||
      this.#program.getSourceFileLocationContext(file).type === "project"
    );
  }

  #fileOf(type: Type): string | undefined {
    return type.node && normalizePath(getSourceLocation(type.node).file.path);
  }
}

function isDeclaration(kind: SyntaxKind): boolean {
  return (
    kind === SyntaxKind.ModelStatement ||
    kind === SyntaxKind.ScalarStatement ||
    kind === SyntaxKind.EnumStatement ||
    kind === SyntaxKind.UnionStatement
  );
}

function isBuiltIn(scalar: Scalar): boolean {
  return scalar.namespace !== undefined && isStdNamespace(scalar.namespace);
}

function indexerOf(model: Model): Model["indexer"] {
  for (let current: Model | undefined = model; current; current = current.baseModel) {
    if (current.indexer) return current.indexer;
  }
  return undefined;
}

/** The element type when `model` is an array. */
function elementType(model: Model): Type | undefined {
  const indexer = indexerOf(model);
  return indexer?.key.name === "integer" ? indexer.value : undefined;
}

/** The value type when `model` accepts additional properties. */
function additionalType(model: Model): Type | undefined {
  const indexer = indexerOf(model);
  return indexer?.key.name === "string" ? indexer.value : undefined;
}

function arrayOf(element: string): string {
  return /^[\w$.]+(\[\])*$/.test(element) ? `${element}[]` : `(${element})[]`;
}

function unionOf(members: string[]): string {
  return members.length > 0 ? [...new Set(members)].join(" | ") : "never";
}
