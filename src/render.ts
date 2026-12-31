import {
  type DiagnosticTarget,
  type EncodeData,
  type Enum,
  type EnumMember,
  getDeprecationDetails,
  getDirectoryPath,
  getDiscriminatedUnion,
  getDoc,
  getEffectiveModelType,
  getEncode,
  getRelativePathFromDirectory,
  getSourceLocation,
  getTypeName,
  type Interface,
  isErrorModel,
  isNeverType,
  isNullType,
  isPathAbsolute,
  isStdNamespace,
  isTemplateDeclaration,
  isTemplateDeclarationOrInstance,
  isVoidType,
  type Model,
  type ModelProperty,
  type Namespace,
  normalizePath,
  type Operation,
  type Program,
  resolveEncodedEnumMemberValue,
  resolveEncodedName,
  type Scalar,
  type SourceFile,
  type Type,
  type Union,
  type UnionVariant,
} from "@typespec/compiler";
import type { HttpOperation, HttpPayloadBody } from "@typespec/http";
import {
  MappedCodeBuilder,
  type PositionEncoding,
  SpanMapFeature,
  type SpanMapFeatures,
  stringIndexToPosition,
} from "ts-content-mapper";
import { type AliasStatementNode, type IdentifierNode, type Node, SyntaxKind } from "./ast.ts";
import { getTsType, type TsType } from "./decorators.ts";
import { baseNameOf, discriminatedModels } from "./discriminator.ts";
import { importedName, tokenizeExpression } from "./expression.ts";
import { httpPartType, isContentType, isHttpFile, isVisible, type Visibility } from "./http.ts";
import {
  type DeclarationNode,
  declarationPath,
  fileItems,
  type ImportedName,
  type Item,
  ModuleNames,
  type NamedType,
  type NamespaceBlock,
  type OperationsNode,
  pascalCase,
  propertyKey,
  tsName,
} from "./names.ts";
import { operationMembers, protocolOf } from "./operation.ts";
import {
  externalMessage,
  inlineOneof,
  isInPackage,
  isOneof,
  jsonName,
  LONG_INTEGERS,
} from "./protobuf.ts";
import { streamOf } from "./stream.ts";
import { type Visibilities, visibilitiesOf } from "./visibility.ts";

const JSON_MIME_TYPE = "application/json";

/** Name of the type with all operations of the program. */
const OPERATIONS = "Operations";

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

/**
 * References between TypeSpec types are not mapped, so TypeScript would only rename some of them
 * when asked from a `.tsp` file.
 */
const TYPE_NAME_FEATURES = SpanMapFeature.All & ~SpanMapFeature.Rename;

/** A range of the `.tsp` text. */
interface Span {
  pos: number;
  end: number;
}

/** Marks a part of generated type text that has an origin. Cannot occur in the text itself. */
const MARK = { end: "\u0003", separator: "\u0002", start: "\u0001" };

/** An exported alias for one member of the type of an operation, such as its input. */
interface OperationAlias {
  name: string;
  text: string;
  /** The name of the operation, or of the interface when the operation is from another file. */
  id: IdentifierNode;
  /** What to use instead of the operation, when that is deprecated. */
  deprecated: string | undefined;
}

/** The literal parts of a URI template, and its expressions as an operator, a name and a modifier. */
const URI_TEMPLATE = /\{([+#./;?&]?)([^{}:*]+)([:*][^{}]*)?\}|[^{}]+/g;

/** The parts of a model that end up in one object type. */
interface ObjectShape {
  properties: ModelProperty[];
  /** Value type of additional properties. */
  additional?: Type;
  /** A base model that has a name in the generated module. */
  base?: Model;
}

/** Types as they are with one visibility, in one representation. */
interface View {
  /** Whether the types are messages in the JSON representation of Protobuf. */
  isProtobuf: boolean;
  /** `undefined` for all properties, no matter their `@visibility`. */
  visibility: Visibility | undefined;
  /** Types being written out in place, to notice recursion. */
  expanding: Set<Type>;
  /** Names of the aliases for types that contain themselves. */
  recursive: Map<Type, string>;
  /** Names of the aliases for exported types that a nested namespace hides, by type or path. */
  hidden: Map<Type | string, string>;
}

/** How object types are declared. */
export const DECLARATION_KINDS = ["interface", "type"] as const;
export type DeclarationKind = (typeof DECLARATION_KINDS)[number];

/** How the parameters in the path of an operation are written: `{id}` or `:id`. */
export const PATH_STYLES = ["braces", "colon"] as const;
export type PathStyle = (typeof PATH_STYLES)[number];

export interface RenderOptions {
  /** Defaults to `interface`. */
  declarationKind?: DeclarationKind;
  /** Defaults to `braces`. */
  pathStyle?: PathStyle;
  /** Whether the properties of object types are `readonly`. */
  readonlyProperties?: boolean;
  /** Whether arrays and tuples are `readonly`. */
  readonlyArrays?: boolean;
}

export interface RenderedFile {
  builder: MappedCodeBuilder;
  /** Converts an index in the `.tsp` text to the position encoding of the protocol. */
  position: (index: number) => number;
}

/**
 * Renders the types declared in `file` as a TypeScript module. The one of `entrypoint` also exports
 * all operations of the program together.
 */
export const render = (
  program: Program,
  file: string,
  encoding: PositionEncoding,
  options: RenderOptions = {},
  entrypoint?: string,
): RenderedFile => {
  const renderer = new Renderer(program, file, encoding, options);
  if (file === entrypoint) renderer.addOperations();
  renderer.render();
  const text = renderer.builder.originalText;
  return {
    builder: renderer.builder,
    position: (index) => stringIndexToPosition(text, index, encoding),
  };
};

class Renderer {
  readonly builder: MappedCodeBuilder;
  readonly #program: Program;
  readonly #file: string;
  readonly #source: string;
  readonly #declarationKind: DeclarationKind;
  readonly #pathStyle: PathStyle;
  /** Written in front of each property and each array, either `readonly ` or nothing. */
  readonly #propertyModifier: string;
  readonly #arrayModifier: string;
  readonly #items: Item[];
  readonly #names: ModuleNames;
  readonly #visibilities: Visibilities;
  readonly #views = new Map<string, View>();
  /** The variants that the properties of a message with an inline `oneof` are made from. */
  readonly #oneofFields = new Map<ModelProperty, UnionVariant>();
  /** How types are written at the moment. */
  #view: View;
  /** Module-private aliases, in the order they are requested. */
  readonly #aliases: { name: string; text: () => string }[] = [];
  /** All operations of the program by name, when this module exports them together. */
  readonly #allOperations = new Map<string, OperationsNode>();
  readonly #operationAliases = new Map<OperationsNode, OperationAlias[]>();
  /** Origins of the text between marks, by their number. */
  readonly #origins: Span[] = [];
  /** Where imported names and module specifiers are written in `@tsType`. */
  readonly #importOrigins = new Map<ImportedName | string, Span[]>();
  readonly #checks: string[] = [];
  /** Name of the helper type that `#checkOverrides` uses, once it is needed. */
  #inherited: string | undefined;
  /** Name of the helper type that `#templateValue` uses, once it is needed. */
  #templateHelper: string | undefined;
  /** Parameters that are a whole request body with the contents of a file. */
  readonly #fileBodies = new Set<ModelProperty>();
  /** How to write the global classes that are used, by their name. */
  readonly #globals = new Map<string, string>();
  /** Whether the names of `Omit` and `Pick` are free, once a variant needs them. */
  #hasUtilities: boolean | undefined;
  /** Name of the type parameter in variants, once it is needed. */
  #key: string | undefined;

  constructor(program: Program, file: string, encoding: PositionEncoding, options: RenderOptions) {
    const script = program.sourceFiles.get(file)!;
    this.#program = program;
    this.#file = file;
    this.#declarationKind = options.declarationKind ?? "interface";
    this.#pathStyle = options.pathStyle ?? "braces";
    this.#propertyModifier = options.readonlyProperties ? "readonly " : "";
    this.#arrayModifier = options.readonlyArrays ? "readonly " : "";
    this.#source = script.file.text;
    this.#items = fileItems(script, (node) => {
      const { kind } = program.checker.getTypeForNode(node);
      // Operations are not a type that something else could have.
      return kind !== "Operation" && kind !== "Interface" && kind !== "Namespace";
    });
    this.#names = new ModuleNames(this.#items);
    this.#visibilities = visibilitiesOf(program);
    this.#view = this.#viewOf(undefined, false);
    this.#declareVariants(this.#items, []);
    // Before anything is written, because these names can hide others.
    this.#declareOperationAliases(this.#items, []);
    this.builder = new MappedCodeBuilder(this.#source, { positionEncoding: encoding });
  }

  #viewOf(visibility: Visibility | undefined, isProtobuf: boolean): View {
    const key = `${visibility}/${isProtobuf}`;
    const view = this.#views.get(key) ?? {
      expanding: new Set(),
      hidden: new Map(),
      isProtobuf,
      recursive: new Map(),
      visibility,
    };
    this.#views.set(key, view);
    return view;
  }

  /** Runs `write` with the properties that `visibility` leaves. */
  #seenWith<T>(
    visibility: Visibility | undefined,
    write: () => T,
    isProtobuf = this.#view.isProtobuf,
  ): T {
    const outer = this.#view;
    this.#view = this.#viewOf(visibility, isProtobuf);
    try {
      return write();
    } finally {
      this.#view = outer;
    }
  }

  #isVisible(property: ModelProperty): boolean {
    const { visibility } = this.#view;
    return visibility === undefined || isVisible(this.#program, property, visibility);
  }

  /** Makes the module export the type `Operations`, unless it already has something of that name. */
  addOperations(): void {
    const all: { name: string; fullName: string; node: OperationsNode }[] = [];
    const collect = (items: Item[], scope: string[]) => {
      for (const item of items) {
        if ("items" in item) {
          collect(item.items, [...scope, item.node.id.sv]);
        } else if (isOperations(item)) {
          const type = this.#program.checker.getTypeForNode(item);
          all.push({
            fullName: getTypeName(type),
            name: [...scope, item.id.sv].join("."),
            node: item,
          });
        }
      }
    };
    for (const script of this.#program.sourceFiles.values()) {
      if (this.#isProjectFile(script.file))
        collect(
          fileItems(script, () => false),
          [],
        );
    }
    if (all.length === 0 || !this.#names.declare(OPERATIONS, [])) return;
    const count = new Map<string, number>();
    for (const { name } of all) count.set(name, (count.get(name) ?? 0) + 1);
    for (const { name, fullName, node } of all) {
      // Files can have the same names when each of them starts with a `namespace X;` of its own.
      this.#allOperations.set(count.get(name) === 1 ? name : fullName, node);
    }
  }

  render(): void {
    this.#writeItems(this.#items, []);
    this.#writeAllOperations();
    // Writing an alias can request more of them, which this loop also visits.
    for (const { name, text } of this.#aliases) {
      this.#write(`type ${name} = ${text()};\n`);
    }
    if (this.#inherited) {
      this.builder.append(`type ${this.#inherited}<T, K> = { [P in keyof T & K]: T[P] };\n`);
    }
    if (this.#templateHelper) {
      // Generic, because TypeScript turns the whole template into `string` with the conditional inside.
      this.builder.append(
        `type ${this.#templateHelper}<T> = T extends string | number | boolean ? T : T extends undefined ? never : string;\n`,
      );
    }
    if (this.#checks.length > 0) {
      const subset = this.#names.unique("Subset");
      this.builder.append(`type ${subset}<A extends B, B> = A;\n`);
      for (const check of this.#checks) {
        this.#write(`type ${this.#names.unique("Check")} = ${subset}<${check}>;\n`);
      }
    }
    this.#writeImports();
    this.builder.append("export {};\n");
  }

  #writeAllOperations(): void {
    if (this.#allOperations.size === 0) return;
    const isType = this.#declarationKind === "type";
    this.builder.append("/** All operations of the program. */\n");
    this.builder.append(`export ${this.#declarationKind} ${OPERATIONS}${isType ? " =" : ""} {\n`);
    for (const [name, node] of this.#allOperations) {
      const file = normalizePath(getSourceLocation(node).file.path);
      this.builder.append(
        `  ${propertyKey(name)}: ${this.#pathText(declarationPath(node), file, [])};\n`,
      );
    }
    this.#writeObjectEnd("");
  }

  /** Appends generated text, turning the marks in it into mappings. */
  #write(text: string): void {
    for (const part of text.split(MARK.start)) {
      const [origin, marked, rest] = part.split(new RegExp(`[${MARK.separator}${MARK.end}]`));
      if (marked === undefined || rest === undefined) {
        this.builder.append(part);
        continue;
      }
      this.#writeSpan(marked, this.#origins[Number(origin)]!);
      this.builder.append(rest);
    }
  }

  #writeSpan(text: string, { pos, end }: Span): void {
    if (this.#source.slice(pos, end) === text) {
      this.builder.appendVerbatim(pos, end);
    } else {
      this.builder.appendAtom(text, pos, end);
    }
  }

  #mark(text: string, origin: Span | undefined): string {
    if (!origin) return text;
    let index = this.#origins.findIndex(({ pos, end }) => pos === origin.pos && end === origin.end);
    if (index < 0) index = this.#origins.push(origin) - 1;
    return `${MARK.start}${index}${MARK.separator}${text}${MARK.end}`;
  }

  #writeImports(): void {
    for (const [specifier, names] of this.#names.imports) {
      const list = names.flatMap((imported) => {
        const { name, local } = imported;
        const [first, ...others] = this.#importOrigins.get(imported) ?? [];
        if (name === local) return this.#mark(name, first);
        return [
          `${this.#mark(name, first)} as ${local}`,
          // An alias hides the original name where it is used. Importing it again for every other
          // place in the `.tsp` file makes a rename reach all of them.
          ...others.map((origin) => `${this.#mark(name, origin)} as ${this.#names.unique(name)}`),
        ];
      });
      const from = this.#mark(JSON.stringify(specifier), this.#importOrigins.get(specifier)?.[0]);
      this.#write(`import type { ${list.join(", ")} } from ${from};\n`);
    }
  }

  #addImportOrigin(key: ImportedName | string, origin: Span | undefined): void {
    if (!origin) return;
    const origins = this.#importOrigins.get(key) ?? [];
    if (!origins.some(({ pos }) => pos === origin.pos)) origins.push(origin);
    this.#importOrigins.set(key, origins);
  }

  #declareVariants(items: Item[], scope: string[]): void {
    for (const item of items) {
      if ("items" in item) {
        this.#declareVariants(item.items, [...scope, tsName(item.node.id.sv)]);
      } else {
        const type = this.#program.checker.getTypeForNode(item);
        // An alias has the type that it stands for, which another declaration writes.
        if (type.node !== item) continue;
        for (const name of this.#visibilities.variantsOf(type).values()) {
          this.#names.declare(name, scope);
        }
        if (type.kind === "Model" && discriminatedModels(this.#program, type)) {
          this.#names.declare(baseNameOf(this.#program, item as DeclarationNode), scope);
        }
      }
    }
  }

  #declareOperationAliases(items: Item[], scope: string[]): void {
    for (const item of items) {
      if ("items" in item) {
        this.#declareOperationAliases(item.items, [...scope, tsName(item.node.id.sv)]);
      } else if (isOperations(item)) {
        const type = this.#program.checker.getTypeForNode(item) as Operation | Interface;
        const aliases = this.#operationsOf(type).flatMap((operation) => {
          const own = type.kind === "Interface" && this.#fileOf(operation) === this.#file;
          const id = (own && operation.node?.id) || item.id;
          const names = type.kind === "Interface" ? [item.id.sv, operation.name] : [item.id.sv];
          const members = operationMembers(protocolOf(this.#program, operation));
          const deprecated = this.#deprecation(operation) ?? this.#deprecation(type);
          return members.map((member) => ({
            deprecated,
            id,
            name: pascalCase(...names, member),
            text: `${operationPath(item, type, operation)}["${member}"]`,
          }));
        });
        // A type that is declared in the `.tsp` file keeps its name.
        const declared = aliases.filter(({ name }) => this.#names.declare(name, scope));
        this.#operationAliases.set(item, declared);
      }
    }
  }

  #operationsOf(type: Operation | Interface): Operation[] {
    if (type.kind === "Operation") return [type];
    return [...type.operations.values()].filter((operation) => !isTemplateDeclaration(operation));
  }

  #writeItems(items: Item[], scope: string[]): void {
    const indent = "  ".repeat(scope.length);
    for (const item of items) {
      if ("items" in item) {
        this.builder.append(`${indent}export namespace `);
        this.#writeName(item.node.id, tsName(item.node.id.sv), TYPE_NAME_FEATURES);
        this.builder.append(" {\n");
        this.#writeItems(item.items, [...scope, tsName(item.node.id.sv)]);
        this.builder.append(`${indent}}\n`);
      } else {
        const write = () => this.#writeItem(item, scope, indent);
        this.#seenWith(undefined, write, isInPackage(this.#namespaceOf(item)));
      }
    }
  }

  #writeItem(item: Exclude<Item, NamespaceBlock>, scope: string[], indent: string): void {
    if (isOperations(item)) this.#writeOperations(item, scope, indent);
    else if (item.kind === SyntaxKind.AliasStatement) this.#writeAlias(item, scope, indent);
    else this.#writeDeclaration(item, scope, indent);
  }

  #namespaceOf(node: Node): Namespace | undefined {
    let parent = node.parent;
    while (parent && parent.kind !== SyntaxKind.NamespaceStatement) {
      // A `namespace X;` at the top of a file is next to what is in it.
      if (parent.kind === SyntaxKind.TypeSpecScript) parent = parent.inScopeNamespaces[0];
      else parent = parent.parent;
    }
    return parent && (this.#program.checker.getTypeForNode(parent) as Namespace);
  }

  #writeDeclaration(node: DeclarationNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node) as NamedType;
    this.#writeDoc(type, indent);
    const tsType = getTsType(this.#program, type);
    if (tsType?.from !== undefined) this.#checkLiterals(type, tsType);
    const isUnion = discriminatedModels(this.#program, type) !== undefined;
    if (type.kind === "Model" && isUnion) {
      const name = baseNameOf(this.#program, node);
      this.#writeObjectHead(node, indent, name, SpanMapFeature.Definition);
      this.#writeObjectBody(type, scope, indent);
      this.#writeDoc(type, indent);
    }
    const isObject = type.kind === "Model" && !elementType(type) && !externalMessage(type);
    if (isObject && !tsType && !isUnion) {
      this.#writeObjectHead(node, indent);
      this.#writeObjectBody(type, scope, indent);
    } else {
      this.builder.append(`${indent}export type `);
      this.#writeName(node.id, tsName(node.id.sv), TYPE_NAME_FEATURES);
      this.#write(` = ${this.#definition(type, scope)};\n`);
    }
    for (const [visibility, name] of this.#visibilities.variantsOf(type)) {
      this.#writeDoc(type, indent);
      this.builder.append(`${indent}export type `);
      this.#writeName(node.id, name, SpanMapFeature.Definition);
      const text = this.#seenWith(visibility, () => this.#variant(type, scope));
      this.#write(` = ${text};\n`);
    }
  }

  /**
   * What the current visibility leaves of an exported type. Based on that type rather than written
   * out, so that renaming a property reaches both.
   */
  #variant(type: NamedType, scope: string[]): string {
    if (type.kind !== "Model" || elementType(type) || discriminatedModels(this.#program, type)) {
      return this.#definition(type, scope);
    }
    // An index signature has to cover the other properties, and `Omit` would drop those.
    if (additionalType(type)) {
      return this.#definition(type, scope);
    }
    this.#hasUtilities ??= ["Omit", "Pick"].every((name) => this.#names.unique(name) === name);
    if (!this.#hasUtilities) return this.#definition(type, scope);

    const { visibility } = this.#view;
    const [all, properties] = this.#seenWith(undefined, () => [
      this.#reference(type, scope),
      this.#objectShape(type, false).properties,
    ]);
    const omitted: string[] = [];
    const changed: string[] = [];
    for (const property of properties) {
      const isLeft = this.#isVisible(property);
      if (isLeft && !this.#visibilities.isAffected(this.#valueOf(property), visibility!)) continue;
      const name = JSON.stringify(this.#propertyName(property));
      omitted.push(name);
      if (!isLeft) continue;
      this.#key ??= this.#names.unique("K");
      const text = this.#propertyText(property, scope);
      changed.push(` & { [${this.#key} in keyof Pick<${all}, ${name}>]: ${text} }`);
    }
    return `Omit<${all}, ${unionOf(omitted)}>${changed.join("")}`;
  }

  /** What decides the type of `property`: itself when it has `@tsType`, or else its type. */
  #valueOf(property: ModelProperty): Type {
    return getTsType(this.#program, property) ? property : property.type;
  }

  /** Starts the declaration of an object type, up to and including its name. */
  #writeObjectHead(
    node: DeclarationNode | OperationsNode,
    indent: string,
    name = tsName(node.id.sv),
    features = TYPE_NAME_FEATURES,
  ): void {
    this.builder.append(`${indent}export ${this.#declarationKind} `);
    this.#writeName(node.id, name, features);
    if (this.#declarationKind === "type") this.builder.append(" =");
  }

  #writeObjectEnd(indent: string): void {
    this.builder.append(this.#declarationKind === "type" ? `${indent}};\n` : `${indent}}\n`);
  }

  /** An operation becomes an object type, and an interface has one member for each operation. */
  #writeOperations(node: OperationsNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node) as Operation | Interface;
    this.#writeDoc(type, indent);
    this.#writeObjectHead(node, indent);
    this.builder.append(" {\n");
    if (type.kind === "Operation") {
      this.#writeOperationBody(type, operationPath(node, type, type), scope, `${indent}  `);
    } else {
      for (const operation of this.#operationsOf(type)) {
        this.#writeDoc(operation, `${indent}  `);
        this.builder.append(`${indent}  `);
        const key = propertyKey(operation.name);
        // An operation can come from an interface of another file.
        if (operation.node && this.#fileOf(operation) === this.#file) {
          this.#writeName(operation.node.id, key, TYPE_NAME_FEATURES);
        } else {
          this.builder.append(key);
        }
        this.builder.append(": {\n");
        const path = operationPath(node, type, operation);
        this.#writeOperationBody(operation, path, scope, `${indent}    `);
        this.builder.append(`${indent}  };\n`);
      }
    }
    this.#writeObjectEnd(indent);
    for (const { name, text, id, deprecated } of this.#operationAliases.get(node) ?? []) {
      this.#writeDocText(undefined, deprecated, indent);
      this.builder.append(`${indent}export type `);
      this.#writeName(id, name, SpanMapFeature.Definition);
      this.builder.append(` = ${text};\n`);
    }
  }

  /** Writes the members of the type of `operation`, which is available as `path`. */
  #writeOperationBody(operation: Operation, path: string, scope: string[], indent: string): void {
    const { parameters } = operation;
    const { http, input, kind, output } = protocolOf(this.#program, operation);
    const body = http?.parameters.body;
    if (body?.bodyKind === "file" && body.property) this.#fileBodies.add(body.property);

    if (http) {
      const route =
        this.#pathStyle === "colon" ? http.path.replaceAll(/\{([^{}]+)\}/g, ":$1") : http.path;
      this.builder.append(`${indent}method: ${JSON.stringify(http.verb)};\n`);
      this.builder.append(`${indent}path: ${JSON.stringify(route)};\n`);
      this.#seenWith(input, () =>
        this.#write(`${indent}pathname: ${this.#pathname(http, path, scope)};\n`),
      );
    }
    if (kind) this.builder.append(`${indent}kind: ${JSON.stringify(kind)};\n`);
    this.#seenWith(input, () => this.#writeInput(parameters, path, scope, indent));
    this.#seenWith(output, () => {
      if (http) this.#writeResponses(http, scope, indent);
      else this.#write(`${indent}output: ${this.#result(operation, scope)};\n`);
    });
  }

  /** The paths that requests can have, with the types of the parameters and without a query. */
  #pathname(http: HttpOperation, owner: string, scope: string[]): string {
    const { operation, parameters, path, uriTemplate } = http;
    const inputs = operation.parameters.properties;
    let hasParameters = false;
    const parts = [...uriTemplate.matchAll(URI_TEMPLATE)].map(
      ([literal, operator, name, modifier]) => {
        if (name === undefined) return escapeTemplate(literal);
        if (operator === "?" || operator === "&") return "";
        hasParameters = true;
        const property = parameters.parameters.find(
          (p) => p.type === "path" && p.name === name,
        )?.param;
        // With a modifier it is not the value itself, but its start or the items of a list.
        const input =
          property && inputs.get(property.name) === property ? `${owner}["input"]` : undefined;
        const value =
          property && !modifier ? this.#templateValue(property, input, scope) : "string";
        // Reserved expansion only changes how the value is encoded.
        let prefix = operator === "+" ? "" : operator!;
        // Exploding repeats the name for each item of a list.
        if (operator === ";" && modifier !== "*") prefix += `${escapeTemplate(name)}=`;
        const text = `${prefix}\${${value}}`;
        // An optional parameter takes its prefix with it.
        return property?.optional ? `\${"" | \`${text}\`}` : text;
      },
    );
    return hasParameters ? `\`${parts.join("")}\`` : JSON.stringify(path);
  }

  /** The type of `property` in a template literal type, or `string` when it cannot be in one. */
  #templateValue(property: ModelProperty, input: string | undefined, scope: string[]): string {
    if (!getTsType(this.#program, property) && this.#isTemplateValue(property.type)) {
      return this.#propertyText(property, scope);
    }
    // Only TypeScript knows what a type of `@tsType` is.
    this.#templateHelper ??= this.#names.unique("PathValue");
    // Based on the input when possible, so that TypeScript reports a wrong `@tsType` only once.
    const text = input
      ? `${input}[${JSON.stringify(this.#propertyName(property))}]`
      : this.#propertyText(property, scope);
    return `${this.#templateHelper}<${text}>`;
  }

  #isTemplateValue(type: Type): boolean {
    if (getTsType(this.#program, type)) return false;
    if (type.kind === "Union") {
      return [...type.variants.values()].every((variant) => this.#isTemplateValue(variant.type));
    }
    if (type.kind === "Scalar") return !this.#mappedScalar(type) && isBuiltIn(closestBuiltIn(type));
    return ["Boolean", "Enum", "EnumMember", "Number", "String"].includes(type.kind);
  }

  /** What `operation` returns, when that is not the body of a response. */
  #result({ returnType }: Operation, scope: string[]): string {
    if (!isVoidType(returnType)) return this.#text(returnType, scope);
    // Protobuf has `google.protobuf.Empty` instead.
    return this.#view.isProtobuf ? "{}" : "undefined";
  }

  #writeInput(parameters: Model, path: string, scope: string[], indent: string): void {
    const shape = this.#objectShape(parameters, false);
    const properties = shape.properties.filter((p) => !isContentType(this.#program, p));
    this.builder.append(`${indent}input: {`);
    if (properties.length > 0 || shape.additional) {
      this.builder.append("\n");
      this.#writeMembers({ ...shape, properties }, parameters, scope, `${indent}  `);
      this.builder.append(indent);
    }
    // Based on the input rather than written out, so that renaming a parameter reaches both.
    this.builder.append(`};\n${indent}parsedInput: ${path}["input"]`);
    const defaults = properties.filter((p) => p.optional && p.defaultValue);
    if (defaults.length > 0) {
      this.builder.append(" & {\n");
      this.#writeMembers({ properties: defaults }, parameters, scope, `${indent}  `, true);
      this.builder.append(`${indent}}`);
    }
    this.builder.append(";\n");
  }

  #writeResponses({ operation, responses }: HttpOperation, scope: string[], indent: string): void {
    const output: { status: number | string; body: string; rest: string }[] = [];
    const error: typeof output = [];
    // `@typespec/http` leaves `null` out of the responses, unless it is in a union that it keeps.
    let missesNull = this.#isNullable(operation.returnType);
    for (const { statusCodes, type, responses: contents } of responses) {
      // Ranges and the default response have no literal type.
      const status = typeof statusCodes === "number" ? statusCodes : "number";
      for (const { body, headers } of contents) {
        const isError = [type, body?.type].some((t) => t && isErrorModel(this.#program, t));
        const text = body ? this.#responseBody(body, scope) : "undefined";
        (isError ? error : output).push({
          body: text,
          rest: `${this.#responseHeaders(headers, scope)}${body ? this.#responseStream(body, scope) : ""}`,
          status,
        });
        if (!isError && status === 200 && body && this.#isNullable(body.type)) missesNull = false;
      }
    }
    if (missesNull) {
      // Without a value there are no headers and no stream either.
      const success = output.find(
        ({ status, body, rest }) => status === 200 && body !== "undefined" && !rest,
      );
      if (success) success.body = unionOf([success.body, "null"]);
      else output.push({ body: "null", rest: "", status: 200 });
    }
    const readonly = this.#propertyModifier;
    const text = (all: typeof output) =>
      unionOf(
        all.map(
          ({ status, body, rest }) =>
            `{ ${readonly}status: ${status}; ${readonly}body: ${body}${rest} }`,
        ),
      );
    this.#write(`${indent}output: ${text(output)};\n`);
    this.#write(`${indent}error: ${text(error)};\n`);
  }

  /** Whether `type` is a union with `null`, directly or in a union inside of it. */
  #isNullable(type: Type): boolean {
    if (type.kind !== "Union" || getDiscriminatedUnion(this.#program, type)[0]) return false;
    return [...type.variants.values()].some(
      (variant) => isNullType(variant.type) || this.#isNullable(variant.type),
    );
  }

  /** The member with the declared headers by their name in lower case, if there are any. */
  #responseHeaders(headers: Record<string, ModelProperty> = {}, scope: string[]): string {
    const members = Object.entries(headers).map(
      ([name, property]) =>
        `${this.#propertyModifier}${propertyKey(name.toLowerCase())}${property.optional ? "?" : ""}: ${this.#propertyText(property, scope)}`,
    );
    if (members.length === 0) return "";
    return `; ${this.#propertyModifier}headers: { ${members.join("; ")} }`;
  }

  /** The member with what `body` streams, if it is a stream. */
  #responseStream(body: HttpPayloadBody, scope: string[]): string {
    const stream = streamOf(this.#program, body);
    if (!stream) return "";
    const readonly = this.#propertyModifier;
    const text =
      "item" in stream
        ? this.#text(stream.item, scope)
        : unionOf(
            stream.events.map(({ data, name }) => {
              const value =
                data.kind === "ModelProperty"
                  ? this.#propertyText(data, scope)
                  : this.#text(data, scope);
              return `{ ${readonly}event: ${JSON.stringify(name)}; ${readonly}data: ${value} }`;
            }),
          );
    return `; ${readonly}stream: ${text}`;
  }

  #responseBody({ bodyKind, type, property }: HttpPayloadBody, scope: string[]): string {
    if (bodyKind === "file" && !getTsType(this.#program, property ?? type)) {
      return getTsType(this.#program, type) ? this.#text(type, scope) : this.#global("Blob");
    }
    if (property) return this.#propertyText(property, scope);
    // `@typespec/http` copies a model without the properties that are not visible.
    const named =
      type.kind === "Model" && !type.name
        ? getEffectiveModelType(this.#program, type, (p) => this.#isVisible(p))
        : type;
    return this.#text(named, scope);
  }

  #writeObjectBody(model: Model, scope: string[], indent: string): void {
    const shape = this.#objectShape(model, true);
    if (shape.base) {
      const base = this.#baseName(shape.base, scope);
      if (this.#declarationKind === "type") {
        this.#write(` ${base} &`);
        this.#checkOverrides(shape.base, shape.properties, model);
      } else {
        this.#write(` extends ${base}`);
      }
    }
    this.builder.append(" {\n");
    this.#writeMembers(shape, model, scope, `${indent}  `);
    this.#writeObjectEnd(indent);
  }

  /**
   * Requires properties to be compatible with those of the same name in `base`. TypeScript does
   * this for `extends`, but an intersection silently turns the property into `never`.
   */
  #checkOverrides(base: Model, properties: ModelProperty[], model: Model): void {
    for (const property of properties) {
      // What a type of `@tsType` contains is only known to TypeScript.
      if (!getTsType(this.#program, base) && !hasProperty(base, property.name)) continue;
      this.#inherited ??= this.#names.unique("Inherited");
      const name = this.#propertyName(property);
      // Not nested in the marks of the property type, which would put the error there.
      const own = unmarked(`{ ${propertyKey(name)}: ${this.#propertyText(property, [])} }`);
      const node = property.node?.kind === SyntaxKind.ModelProperty ? property.node.id : undefined;
      const origin =
        (node && this.#spanOf(node)) ?? this.#spanOf((model.node as DeclarationNode).id);
      const inherited = `${this.#inherited}<${this.#baseName(base, [])}, ${JSON.stringify(name)}>`;
      this.#checks.push(`${this.#mark(own, origin)}, ${inherited}`);
    }
  }

  /** Writes the properties of `model`. With `required`, none of them is optional. */
  #writeMembers(
    shape: ObjectShape,
    model: Model,
    scope: string[],
    indent: string,
    required = false,
  ): void {
    for (const property of shape.properties) {
      this.#writeDoc(this.#oneofFields.get(property) ?? property, indent);
      this.builder.append(`${indent}${this.#propertyModifier}`);
      this.#writePropertyKey(property, model);
      this.#write(
        `${property.optional && !required ? "?" : ""}: ${this.#propertyText(property, scope)};\n`,
      );
    }
    if (shape.additional) this.#write(`${indent}${this.#indexSignature(shape, scope)};\n`);
  }

  /** An `alias` only exists as a name: other types refer to what it stands for. */
  #writeAlias(node: AliasStatementNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node);
    // The compiler only knows the documentation of the type that the alias stands for.
    const docs = node.docs?.flatMap(({ content }) => content.map(({ text }) => text));
    this.#writeDocText(docs?.join("\n"), this.#deprecation(node), indent);
    this.builder.append(`${indent}export type `);
    this.#writeName(node.id, tsName(node.id.sv), TYPE_NAME_FEATURES);
    this.#write(` = ${this.#text(type, scope)};\n`);
  }

  #writeName(
    id: IdentifierNode,
    name: string,
    features: SpanMapFeatures = SpanMapFeature.All,
  ): void {
    if (this.#source.slice(id.pos, id.end) === name) {
      this.builder.appendVerbatim(id.pos, id.end, features);
    } else {
      // The new name would replace text that means something else, such as a quoted name.
      this.builder.appendAlias(name, id.pos, id.end, features & ~SpanMapFeature.Rename);
    }
  }

  #writePropertyKey(property: ModelProperty, model: Model): void {
    const key = this.#propertyKey(property);
    // The field of a `oneof` has the node of its variant.
    const node = property.node as Node | undefined;
    // A property that comes from another file has no position in this one.
    const hasId = node?.kind === SyntaxKind.ModelProperty || node?.kind === SyntaxKind.UnionVariant;
    if (hasId && node.id && this.#fileOf(property) === this.#file) {
      this.#writeName(node.id, key);
    } else {
      const source = this.#sourceOf(property, model);
      if (source) this.builder.appendAtom(key, source.pos, source.end, SpanMapFeature.Definition);
      else this.builder.append(key);
    }
  }

  /** The `...Source` or `is Source` of `model` that brings in a property of another file. */
  #sourceOf(property: ModelProperty, model: Model): Node | undefined {
    if (model.node?.kind !== SyntaxKind.ModelStatement) return undefined;
    const sources: Node[] = model.node.properties.flatMap((node) =>
      node.kind === SyntaxKind.ModelSpreadProperty ? node.target : [],
    );
    if (model.node.is) sources.push(model.node.is);
    return sources.find((node) => {
      const type = this.#program.checker.getTypeForNode(node);
      return (
        type.kind === "Model" && type.properties.get(property.name) === property.sourceProperty
      );
    });
  }

  #writeDoc(type: Type, indent: string): void {
    this.#writeDocText(getDoc(this.#program, type), this.#deprecation(type), indent);
  }

  /** The message of `#deprecated`. */
  #deprecation(target: Type | AliasStatementNode): string | undefined {
    return getDeprecationDetails(this.#program, target)?.message;
  }

  #writeDocText(text: string | undefined, deprecated: string | undefined, indent: string): void {
    const tag = deprecated === undefined ? "" : `\n@deprecated ${deprecated}`;
    const doc = `${text?.trim() ?? ""}${tag}`.trim().replaceAll("*/", "*\\/");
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
    const { visibility } = this.#view;
    if (visibility !== undefined && !this.#visibilities.isAffected(type, visibility)) {
      return this.#seenWith(undefined, () => this.#text(type, scope));
    }
    const hasName = visibility === undefined || this.#visibilities.variantsOf(type).has(visibility);
    if (hasName && this.#isExported(type)) return this.#reference(type as NamedType, scope);
    return this.#definition(type, scope);
  }

  /** What `type` stands for, ignoring its own name. */
  #definition(type: Type, scope: string[]): string {
    const tsType = getTsType(this.#program, type);
    if (tsType) return this.#tsType(tsType);
    const part = httpPartType(this.#program, type);
    if (part) return this.#httpPart(part, scope);
    const message = type.kind === "Model" && externalMessage(type);
    if (message) return message;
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
        return `${this.#arrayModifier}[${type.values.map((value) => this.#text(value, scope)).join(", ")}]`;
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

  /** The content of a part in a multipart form, where files are not JSON. */
  #httpPart(type: Type, scope: string[]): string {
    if (getTsType(this.#program, type) || !isHttpFile(this.#program, type)) {
      return this.#text(type, scope);
    }
    return this.#global("File");
  }

  /** A global class. Another type of the module can have the same name. */
  #global(name: string): string {
    const known = this.#globals.get(name);
    if (known) return known;
    const text =
      this.#names.unique(name) === name ? name : `InstanceType<typeof globalThis.${name}>`;
    this.#globals.set(name, text);
    return text;
  }

  /** The expression of `@tsType`, with its first name imported when it has a module. */
  #tsType({ type, from, typeTarget, fromTarget }: TsType): string {
    const origin = this.#stringOrigin(typeTarget, type);
    const originOf = (index: number, length: number): Span | undefined =>
      origin?.exact ? { end: origin.pos + index + length, pos: origin.pos + index } : origin;
    const tokens = tokenizeExpression(type);
    const first = from === undefined ? undefined : importedName(type);
    let local = first?.text;
    if (from !== undefined && first) {
      const specifier = isPathAbsolute(from) ? this.#specifier(from) : from;
      const imported = this.#names.import(specifier, first.text);
      local = imported.local;
      for (const token of tokens) {
        if (token.isName && token.text === first.text) {
          this.#addImportOrigin(imported, originOf(token.index, token.text.length));
        }
      }
      this.#addImportOrigin(specifier, fromTarget && this.#spanOf(fromTarget));
    }
    const expression = tokens
      .map(({ text, index, isName }) =>
        this.#mark(isName && text === first?.text ? local! : text, originOf(index, text.length)),
      )
      .join("");
    // Function and conditional types cannot be a member of a union as they are.
    return tokens.some(({ text, isName }) => !isName && /=>|\?/.test(text))
      ? `(${expression})`
      : expression;
  }

  /** The span of `target` when it is in this file. */
  #spanOf(target: DiagnosticTarget): Span | undefined {
    const location = getSourceLocation(target);
    if (!location || normalizePath(location.file.path) !== this.#file) return undefined;
    return { end: location.end, pos: location.pos };
  }

  /** Like `#spanOf`, but narrowed to `text` when the string literal contains it as is. */
  #stringOrigin(target: DiagnosticTarget, text: string): (Span & { exact: boolean }) | undefined {
    const span = this.#spanOf(target);
    if (!span) return undefined;
    const offset = this.#source.slice(span.pos, span.end).indexOf(text);
    if (offset < 0) return { ...span, exact: false };
    const pos = span.pos + offset;
    return { end: pos + text.length, exact: true, pos };
  }

  /**
   * Requires an enum or a union of literals to have the same values as the TypeScript type.
   * Comparing them as strings makes this work for TypeScript enums too.
   */
  #checkLiterals(type: NamedType, tsType: TsType): void {
    const literals = this.#literals(type);
    if (!literals) return;
    const actual = `\`\${${this.#tsType(tsType)}}\``;
    const expected = [...literals].map(([value, node]) => {
      const text = JSON.stringify(value);
      return { marked: this.#mark(text, node && this.#spanOf(node)), text };
    });
    for (const { marked } of expected) this.#checks.push(`${marked}, ${actual}`);
    const { id } = type.node as DeclarationNode;
    // Not nested in the marks of the expression, which would put the error there.
    const all = this.#mark(unmarked(actual), { end: id.end, pos: id.pos });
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
        return new Map([[String(this.#memberValue(type)), type]]);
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

  /** Writes out a model or a union in place, falling back to an alias when it contains itself. */
  #expand(type: Model | Union, scope: string[]): string {
    const { expanding, recursive } = this.#view;
    const alias = recursive.get(type);
    if (alias) return alias;
    const write = (from: string[]) => {
      expanding.add(type);
      const text = type.kind === "Model" ? this.#modelOrUnion(type, from) : this.#union(type, from);
      expanding.delete(type);
      return text;
    };
    if (expanding.has(type)) {
      return this.#alias(recursive, type, tsName(type.name || "Anonymous"), () => write([]));
    }
    const text = write(scope);
    return recursive.get(type) ?? text;
  }

  #alias<K>(names: Map<K, string>, key: K, base: string, text: () => string): string {
    const name = this.#names.unique(base);
    names.set(key, name);
    const { isProtobuf, visibility } = this.#view;
    this.#aliases.push({ name, text: () => this.#seenWith(visibility, text, isProtobuf) });
    return name;
  }

  #modelOrUnion(model: Model, scope: string[]): string {
    const members = discriminatedModels(this.#program, model);
    if (!members) return this.#model(model, scope);
    return unionOf(members.map((member) => this.#text(member, scope)));
  }

  #model(model: Model, scope: string[]): string {
    const element = elementType(model);
    if (element) return `${this.#arrayModifier}${arrayOf(this.#text(element, scope))}`;
    const shape = this.#objectShape(model, false);
    const members = shape.properties.map(
      (property) =>
        `${this.#propertyModifier}${this.#propertyKey(property)}${property.optional ? "?" : ""}: ${this.#propertyText(property, scope)}`,
    );
    if (shape.additional) members.push(this.#indexSignature(shape, scope));
    const text = members.length > 0 ? `{ ${members.join("; ")} }` : "{}";
    return shape.base ? `${this.#baseName(shape.base, scope)} & ${text}` : text;
  }

  #objectShape(model: Model, allowBase: boolean): ObjectShape {
    const additional = additionalType(model);
    const chain = [model];
    let base = model.baseModel;
    const isKept = (candidate: Model) =>
      getTsType(this.#program, candidate) !== undefined ||
      // An index signature has to cover inherited properties too, so those models are flattened.
      (allowBase && !additional && this.#isExported(candidate));
    while (base && !isKept(base)) {
      chain.unshift(base);
      base = base.baseModel;
    }
    const properties = new Map<string, ModelProperty>();
    for (const { properties: own } of chain) {
      for (const [name, property] of own) properties.set(name, property);
    }
    // `never` is how TypeSpec removes a property.
    const visible = [...properties.values()].filter(
      (property) => !isNeverType(property.type) && this.#isVisible(property),
    );
    return {
      properties: this.#view.isProtobuf
        ? visible.flatMap((property) => this.#fieldsOf(property))
        : visible,
      ...(additional && { additional }),
      ...(base && { base }),
    };
  }

  /** The fields that a message has for `property`, which are several for an inline `oneof`. */
  #fieldsOf(property: ModelProperty): ModelProperty[] {
    return (
      inlineOneof(property)?.map((variant) => this.#oneofField(variant, property)) ?? [property]
    );
  }

  #oneofField(variant: UnionVariant, sourceProperty: ModelProperty): ModelProperty {
    const { name, node, type } = variant;
    const field = {
      ...sourceProperty,
      name: String(name),
      node,
      optional: true,
      sourceProperty,
      type,
    };
    // Only its own members are used, and none of what the compiler knows about the property.
    const property = field as unknown as ModelProperty;
    this.#oneofFields.set(property, variant);
    return property;
  }

  /** An interface can only extend a name, not any other expression. */
  #baseName(base: Model, scope: string[]): string {
    if (this.#isExported(base)) {
      const isUnion = discriminatedModels(this.#program, base) !== undefined;
      const name = isUnion ? baseNameOf(this.#program, base.node as DeclarationNode) : undefined;
      return this.#reference(base, scope, name);
    }
    return (
      this.#view.hidden.get(base) ??
      this.#alias(this.#view.hidden, base, tsName(base.name || "Base"), () =>
        this.#definition(base, []),
      )
    );
  }

  /** TypeScript requires the index signature to accept the declared properties as well. */
  #indexSignature(shape: ObjectShape, scope: string[]): string {
    const values = new Set([this.#text(shape.additional!, scope)]);
    for (const property of shape.properties) {
      values.add(this.#propertyText(property, scope));
      if (property.optional) values.add("undefined");
    }
    return `${this.#propertyModifier}[key: string]: ${values.has("unknown") ? "unknown" : [...values].join(" | ")}`;
  }

  #union(union: Union, scope: string[]): string {
    const [discriminated] = getDiscriminatedUnion(this.#program, union);
    if (discriminated?.options.envelope === "object") {
      const { discriminatorPropertyName, envelopePropertyName } = discriminated.options;
      const readonly = this.#propertyModifier;
      const envelope = (kind: string, value: Type) =>
        `{ ${readonly}${propertyKey(discriminatorPropertyName)}: ${kind}; ${readonly}${propertyKey(envelopePropertyName)}: ${this.#text(value, scope)} }`;
      const variants = [...discriminated.variants].map(([kind, value]) =>
        envelope(JSON.stringify(kind), value),
      );
      if (discriminated.defaultVariant) {
        variants.push(envelope("string", discriminated.defaultVariant));
      }
      return unionOf(variants);
    }
    const variants = [...union.variants.values()];
    if (this.#view.isProtobuf && isOneof(union)) {
      const fields = variants.map(
        ({ name, type }) =>
          `${this.#propertyModifier}${propertyKey(jsonName(String(name)))}?: ${this.#text(type, scope)}`,
      );
      return `{ ${fields.join("; ")} }`;
    }
    return unionOf(variants.map(({ type }) => this.#text(type, scope)));
  }

  #scalar(scalar: Scalar, scope: string[]): string {
    const mapped = this.#mappedScalar(scalar);
    if (mapped) return this.#text(mapped, scope);
    if (this.#view.isProtobuf && LONG_INTEGERS.has(closestBuiltIn(scalar).name)) return "string";
    for (let current: Scalar | undefined = scalar; current; current = current.baseScalar) {
      const encode = getEncode(this.#program, current);
      if (encode) return this.#text(encode.type, scope);
      const builtIn = isBuiltIn(current) && SCALARS.get(current.name);
      if (builtIn) return builtIn;
    }
    return "unknown";
  }

  /**
   * The closest scalar that `scalar` extends with a TypeScript type of its own. Built-in scalars do
   * not inherit from each other: `int32` extends `int64`, but only one of them is a `bigint`.
   */
  #mappedScalar(scalar: Scalar): Scalar | undefined {
    for (let current: Scalar | undefined = scalar; current; current = current.baseScalar) {
      if (getTsType(this.#program, current)) return current;
      if (isBuiltIn(current)) return undefined;
    }
    return undefined;
  }

  #enum(type: Enum): string {
    return unionOf([...type.members.values()].map((member) => this.#literal(member)));
  }

  #literal(member: EnumMember): string {
    return JSON.stringify(this.#memberValue(member));
  }

  #memberValue(member: EnumMember): string | number {
    // The value is only the number of the name in Protobuf.
    if (this.#view.isProtobuf) return member.name;
    return resolveEncodedEnumMemberValue(this.#program, member, JSON_MIME_TYPE);
  }

  #propertyName(property: ModelProperty): string {
    if (this.#view.isProtobuf) return jsonName(property.name);
    return resolveEncodedName(this.#program, property, JSON_MIME_TYPE);
  }

  #propertyKey(property: ModelProperty): string {
    return propertyKey(this.#propertyName(property));
  }

  #propertyText(property: ModelProperty, scope: string[]): string {
    const tsType = getTsType(this.#program, property);
    if (tsType) return this.#tsType(tsType);
    if (this.#fileBodies.has(property) && !getTsType(this.#program, property.type)) {
      return this.#global("Blob");
    }
    const encode = getEncode(this.#program, property);
    return encode ? this.#encoded(property.type, encode, scope) : this.#text(property.type, scope);
  }

  /** `@encode` on a property applies to its value, but not to the likes of `null` next to it. */
  #encoded(type: Type, encode: EncodeData, scope: string[]): string {
    if (type.kind === "Union") {
      return unionOf([...type.variants.values()].map((v) => this.#encoded(v.type, encode, scope)));
    }
    const applies =
      type.kind === "Scalar"
        ? !this.#mappedScalar(type)
        : type.kind === "Model" && !getTsType(this.#program, type) && elementType(type);
    return this.#text(applies ? encode.type : type, scope);
  }

  /** Refers to `type`, or to what is declared next to it as `name`. */
  #reference(type: NamedType, scope: string[], name?: string): string {
    const path = declarationPath(type.node as DeclarationNode);
    const { visibility } = this.#view;
    const variant =
      visibility === undefined ? undefined : this.#visibilities.variantsOf(type).get(visibility);
    const other = name ?? variant;
    if (other) path.splice(-1, 1, other);
    return (
      this.#pathText(path, this.#fileOf(type)!, scope) ??
      this.#view.hidden.get(path.join(".")) ??
      this.#alias(this.#view.hidden, path.join("."), path.at(-1)!, () => path.join("."))
    );
  }

  /** How to write a declaration of `file`, or `undefined` when the namespace `scope` hides it. */
  #pathText(path: string[], file: string, scope: string[]): string | undefined {
    if (file === this.#file) return this.#names.resolve(path, scope);
    const [root, ...rest] = path;
    return [this.#names.import(this.#specifier(file), root!).local, ...rest].join(".");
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
    if (isTemplateDeclarationOrInstance(type)) return false;
    return this.#isProjectFile(getSourceLocation(type.node).file);
  }

  #isProjectFile(file: SourceFile): boolean {
    return (
      normalizePath(file.path) === this.#file ||
      this.#program.getSourceFileLocationContext(file).type === "project"
    );
  }

  #fileOf(type: Type): string | undefined {
    return type.node && normalizePath(getSourceLocation(type.node).file.path);
  }
}

const isDeclaration = (kind: SyntaxKind): boolean =>
  kind === SyntaxKind.ModelStatement ||
  kind === SyntaxKind.ScalarStatement ||
  kind === SyntaxKind.EnumStatement ||
  kind === SyntaxKind.UnionStatement;

const isOperations = (item: Item): item is OperationsNode =>
  !("items" in item) &&
  (item.kind === SyntaxKind.OperationStatement || item.kind === SyntaxKind.InterfaceStatement);

/** How to write the type of `operation`, which `node` declares on its own or as a member. */
const operationPath = (
  node: OperationsNode,
  type: Operation | Interface,
  operation: Operation,
): string => {
  const name = tsName(node.id.sv);
  return type.kind === "Operation" ? name : `${name}[${JSON.stringify(operation.name)}]`;
};

const isBuiltIn = (scalar: Scalar): boolean =>
  scalar.namespace !== undefined && isStdNamespace(scalar.namespace);

/** The built-in scalar that `scalar` is or extends. Built-in ones extend each other as well. */
const closestBuiltIn = (scalar: Scalar): Scalar => {
  let current = scalar;
  while (current.baseScalar && !isBuiltIn(current)) current = current.baseScalar;
  return current;
};

const indexerOf = (model: Model): Model["indexer"] => {
  for (let current: Model | undefined = model; current; current = current.baseModel) {
    if (current.indexer) return current.indexer;
  }
  return undefined;
};

/** The element type when `model` is an array. */
const elementType = (model: Model): Type | undefined => {
  const indexer = indexerOf(model);
  return indexer?.key.name === "integer" ? indexer.value : undefined;
};

/** The value type when `model` accepts additional properties. */
const additionalType = (model: Model): Type | undefined => {
  const indexer = indexerOf(model);
  return indexer?.key.name === "string" ? indexer.value : undefined;
};

const hasProperty = (model: Model, name: string): boolean => {
  for (let current: Model | undefined = model; current; current = current.baseModel) {
    if (current.properties.has(name)) return true;
  }
  return false;
};

const escapeTemplate = (text: string): string => text.replaceAll(/[`\\]|\$(?=\{)/g, "\\$&");

const arrayOf = (element: string): string =>
  /^[\p{ID_Continue}$.]+(\[\])*$/u.test(unmarked(element)) ? `${element}[]` : `(${element})[]`;

const unionOf = (members: string[]): string =>
  members.length > 0 ? [...new Set(members)].join(" | ") : "never";

/** Type text without the marks and the origins they refer to. */
const unmarked = (text: string): string =>
  text.replaceAll(new RegExp(`${MARK.start}\\d+${MARK.separator}|${MARK.end}`, "g"), "");
