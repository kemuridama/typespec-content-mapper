import {
  getEffectiveModelType,
  getTypeName,
  type Interface,
  isErrorModel,
  isTemplateDeclaration,
  isVoidType,
  type Model,
  type ModelProperty,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import type { HttpOperation, HttpPayloadBody } from "@typespec/http";
import { SpanMapFeature } from "ts-content-mapper";
import type { IdentifierNode } from "../ast.ts";
import { getTsType } from "../decorators.ts";
import { isContentType } from "../http.ts";
import { filePathOf } from "../location.ts";
import {
  declarationPath,
  declaredName,
  fileItems,
  isOperations,
  type Item,
  type ModuleNames,
  type OperationsNode,
  pascalCase,
  propertyKey,
} from "../names.ts";
import { operationMembers, protocolOf } from "../operation.ts";
import { streamOf } from "../stream.ts";
import type { RenderedModule } from "./module.ts";
import type { ObjectWriter } from "./object-writer.ts";
import { type Output, TYPE_NAME_FEATURES } from "./output.ts";
import { escapeTemplate, objectOf, unionOf } from "./text.ts";
import type { TypeText } from "./type-text.ts";
import { closestBuiltIn, isBuiltIn, isNullable, mappedScalar } from "./types.ts";

/** Name of the type with all operations of the program. */
const OPERATIONS = "Operations";

/** The literal parts of a URI template, and its expressions as an operator, a name and a modifier. */
const URI_TEMPLATE = /\{([+#./;?&]?)([^{}:*]+)([:*][^{}]*)?\}|[^{}]+/g;

/** An exported alias for one member of the type of an operation, such as its input. */
interface OperationAlias {
  name: string;
  text: string;
  /** The name of the operation, or of the interface when the operation is from another file. */
  id: IdentifierNode;
  /** What to use instead of the operation, when that is deprecated. */
  deprecated: string | undefined;
}

/** One response that an operation can have. */
interface OperationResponse {
  status: number | string;
  body: string;
  /** The members next to the status and the body. */
  others: string[];
}

/** Writes the types of operations and interfaces. */
export class OperationWriter {
  readonly #module: RenderedModule;
  readonly #program: Program;
  readonly #names: ModuleNames;
  readonly #types: TypeText;
  readonly #objects: ObjectWriter;
  readonly #output: Output;
  /** All operations of the program by name, when this module exports them together. */
  readonly #allOperations = new Map<string, OperationsNode>();
  readonly #aliases = new Map<OperationsNode, OperationAlias[]>();

  constructor(module: RenderedModule, types: TypeText, objects: ObjectWriter) {
    this.#module = module;
    this.#program = module.program;
    this.#names = module.names;
    this.#types = types;
    this.#objects = objects;
    this.#output = module.output;
  }

  /** Makes the module export the type `Operations`, unless it already has something of that name. */
  addAll(): void {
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
      if (!this.#module.isProjectFile(script.file)) continue;
      const items = fileItems(script, () => false);
      collect(items, []);
    }
    if (all.length === 0 || !this.#names.declare(OPERATIONS, [])) return;
    const count = new Map<string, number>();
    for (const { name } of all) count.set(name, (count.get(name) ?? 0) + 1);
    for (const { name, fullName, node } of all) {
      // Files can have the same names when each of them starts with a `namespace X;` of its own.
      this.#allOperations.set(count.get(name) === 1 ? name : fullName, node);
    }
  }

  /** Reserves the names of the aliases for the members of operations. */
  declareAliases(items: Item[], scope: string[]): void {
    for (const item of items) {
      if ("items" in item) {
        this.declareAliases(item.items, [...scope, declaredName(item.node)]);
      } else if (isOperations(item)) {
        const type = this.#program.checker.getTypeForNode(item) as Operation | Interface;
        const aliases = this.#operationsOf(type).flatMap((operation) => {
          const own = type.kind === "Interface" && this.#module.has(operation);
          const id = (own && operation.node?.id) || item.id;
          const names = type.kind === "Interface" ? [item.id.sv, operation.name] : [item.id.sv];
          const members = operationMembers(protocolOf(this.#program, operation));
          const deprecated =
            this.#objects.deprecation(operation) ?? this.#objects.deprecation(type);
          return members.map((member) => ({
            deprecated,
            id,
            name: pascalCase(...names, member),
            text: `${operationPath(item, type, operation)}["${member}"]`,
          }));
        });
        // A type that is declared in the `.tsp` file keeps its name.
        const declared = aliases.filter(({ name }) => this.#names.declare(name, scope));
        this.#aliases.set(item, declared);
      }
    }
  }

  #operationsOf(type: Operation | Interface): Operation[] {
    if (type.kind === "Operation") return [type];
    return [...type.operations.values()].filter((operation) => !isTemplateDeclaration(operation));
  }

  /** Writes the type `Operations`, if `addAll` found any. */
  writeAll(): void {
    if (this.#allOperations.size === 0) return;
    const { declarationKind } = this.#module.options;
    this.#output.append("/** All operations of the program. */\n");
    this.#output.append(
      `export ${declarationKind} ${OPERATIONS}${declarationKind === "type" ? " =" : ""} {\n`,
    );
    for (const [name, node] of this.#allOperations) {
      const file = filePathOf(node);
      this.#output.append(
        `  ${propertyKey(name)}: ${this.#types.pathText(declarationPath(node), file, [])};\n`,
      );
    }
    this.#objects.writeEnd("");
  }

  /** An operation becomes an object type, and an interface has one member for each operation. */
  write(node: OperationsNode, scope: string[], indent: string): void {
    const type = this.#program.checker.getTypeForNode(node) as Operation | Interface;
    this.#objects.writeDoc(type, indent);
    this.#objects.writeHead(node, indent);
    this.#output.append(" {\n");
    if (type.kind === "Operation") {
      this.#writeBody(type, operationPath(node, type, type), scope, `${indent}  `);
    } else {
      for (const operation of this.#operationsOf(type)) {
        this.#objects.writeDoc(operation, `${indent}  `);
        this.#output.append(`${indent}  `);
        const key = propertyKey(operation.name);
        // An operation can come from an interface of another file.
        if (operation.node && this.#module.has(operation)) {
          this.#output.writeName(operation.node.id, key, TYPE_NAME_FEATURES);
        } else {
          this.#output.append(key);
        }
        this.#output.append(": {\n");
        const path = operationPath(node, type, operation);
        this.#writeBody(operation, path, scope, `${indent}    `);
        this.#output.append(`${indent}  };\n`);
      }
    }
    this.#objects.writeEnd(indent);
    for (const { name, text, id, deprecated } of this.#aliases.get(node) ?? []) {
      this.#output.writeDoc(undefined, deprecated, indent);
      this.#output.append(`${indent}export type `);
      this.#output.writeName(id, name, SpanMapFeature.Definition);
      this.#output.append(` = ${text};\n`);
    }
  }

  /** Writes the members of the type of `operation`, which is available as `path`. */
  #writeBody(operation: Operation, path: string, scope: string[], indent: string): void {
    const { parameters } = operation;
    const { http, input, isPatch, kind, output } = protocolOf(this.#program, operation);
    const body = http?.parameters.body;
    if (body?.bodyKind === "file" && body.property) this.#types.addFileBody(body.property);
    if (http && isPatch) this.#addPatch(http);

    if (http) {
      const route =
        this.#module.options.pathStyle === "colon"
          ? http.path.replaceAll(/\{([^{}]+)\}/g, ":$1")
          : http.path;
      this.#output.append(`${indent}method: ${JSON.stringify(http.verb)};\n`);
      this.#output.append(`${indent}path: ${JSON.stringify(route)};\n`);
      this.#types.seenWith(input, () =>
        this.#output.write(`${indent}pathname: ${this.#pathname(http, path, scope)};\n`),
      );
    }
    if (kind) this.#output.append(`${indent}kind: ${JSON.stringify(kind)};\n`);
    this.#types.seenWith(input, () => this.#writeInput(parameters, path, scope, indent));
    this.#types.seenWith(output, () => {
      if (http) this.#writeResponses(http, scope, indent);
      else this.#output.write(`${indent}output: ${this.#result(operation, scope)};\n`);
    });
  }

  /** Makes the properties in the body of `http` optional. */
  #addPatch({ operation, parameters: { body, parameters } }: HttpOperation): void {
    const metadata = new Set(parameters.map(({ param }) => param));
    // Without a property of its own, the body is everything that is not sent elsewhere.
    const properties = [...operation.parameters.properties.values()].filter(
      (property) => !metadata.has(property),
    );
    this.#types.addPatch(body?.property ? [] : properties, metadata, body?.property);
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
      return this.#types.propertyText(property, scope);
    }
    // Only TypeScript knows what a type of `@tsType` is.
    const helper = this.#module.helper("PathValue");
    // Based on the input when possible, so that TypeScript reports a wrong `@tsType` only once.
    const text = input
      ? `${input}[${JSON.stringify(this.#types.propertyName(property))}]`
      : this.#types.propertyText(property, scope);
    return `${helper}<${text}>`;
  }

  #isTemplateValue(type: Type): boolean {
    if (getTsType(this.#program, type)) return false;
    if (type.kind === "Union") {
      return [...type.variants.values()].every((variant) => this.#isTemplateValue(variant.type));
    }
    if (type.kind === "Scalar") {
      return !mappedScalar(this.#program, type) && isBuiltIn(closestBuiltIn(type));
    }
    return ["Boolean", "Enum", "EnumMember", "Number", "String"].includes(type.kind);
  }

  /** What `operation` returns, when that is not the body of a response. */
  #result({ returnType }: Operation, scope: string[]): string {
    if (!isVoidType(returnType)) return this.#types.text(returnType, scope);
    // Protobuf has `google.protobuf.Empty` instead.
    return this.#types.isProtobuf ? "{}" : "undefined";
  }

  #writeInput(parameters: Model, path: string, scope: string[], indent: string): void {
    const shape = this.#types.objectShape(parameters, false);
    const properties = shape.properties.filter((p) => !isContentType(this.#program, p));
    this.#output.append(`${indent}input: {`);
    if (properties.length > 0 || shape.additional) {
      this.#output.append("\n");
      this.#objects.writeMembers({ ...shape, properties }, parameters, scope, `${indent}  `);
      this.#output.append(indent);
    }
    // Based on the input rather than written out, so that renaming a parameter reaches both.
    this.#output.append(`};\n${indent}parsedInput: ${path}["input"]`);
    const defaults = properties.filter(
      (p) => p.optional && p.defaultValue && !this.#types.isPatched(p),
    );
    if (defaults.length > 0) {
      this.#output.append(" & {\n");
      this.#objects.writeMembers({ properties: defaults }, parameters, scope, `${indent}  `, true);
      this.#output.append(`${indent}}`);
    }
    this.#output.append(";\n");
  }

  #writeResponses({ operation, responses }: HttpOperation, scope: string[], indent: string): void {
    const output: OperationResponse[] = [];
    const error: OperationResponse[] = [];
    // `@typespec/http` leaves `null` out of the responses, unless it is in a union that it keeps.
    let missesNull = isNullable(this.#program, operation.returnType);
    for (const { statusCodes, type, responses: contents } of responses) {
      // Ranges and the default response have no literal type.
      const status = typeof statusCodes === "number" ? statusCodes : "number";
      for (const { body, headers } of contents) {
        const isError = [type, body?.type].some((t) => t && isErrorModel(this.#program, t));
        (isError ? error : output).push({
          body: body ? this.#responseBody(body, scope) : "undefined",
          others: [
            ...this.#responseHeaders(headers, scope),
            ...(body ? this.#responseStream(body, scope) : []),
          ],
          status,
        });
        if (!isError && status === 200 && body && isNullable(this.#program, body.type)) {
          missesNull = false;
        }
      }
    }
    if (missesNull) {
      // Without a value there are no headers and no stream either.
      const success = output.find(
        ({ status, body, others }) => status === 200 && body !== "undefined" && others.length === 0,
      );
      if (success) success.body = unionOf([success.body, "null"]);
      else output.push({ body: "null", others: [], status: 200 });
    }
    this.#output.write(`${indent}output: ${this.#responseUnion(output)};\n`);
    this.#output.write(`${indent}error: ${this.#responseUnion(error)};\n`);
  }

  #responseUnion(responses: OperationResponse[]): string {
    return unionOf(
      responses.map(({ status, body, others }) =>
        objectOf([
          this.#types.member("status", String(status)),
          this.#types.member("body", body),
          ...others,
        ]),
      ),
    );
  }

  /** The member with the declared headers by their name in lower case, if there are any. */
  #responseHeaders(headers: Record<string, ModelProperty> = {}, scope: string[]): string[] {
    const members = Object.entries(headers).map(([name, property]) =>
      this.#types.member(
        name.toLowerCase(),
        this.#types.propertyText(property, scope),
        property.optional,
      ),
    );
    return members.length > 0 ? [this.#types.member("headers", objectOf(members))] : [];
  }

  /** The member with what `body` streams, if it is a stream. */
  #responseStream(body: HttpPayloadBody, scope: string[]): string[] {
    const stream = streamOf(this.#program, body);
    if (!stream) return [];
    if ("item" in stream) {
      return [this.#types.member("stream", this.#types.text(stream.item, scope))];
    }
    const events = stream.events.map(({ data, name }) =>
      objectOf([
        this.#types.member("event", JSON.stringify(name)),
        this.#types.member("data", this.#types.text(data, scope)),
      ]),
    );
    return [this.#types.member("stream", unionOf(events))];
  }

  #responseBody({ bodyKind, type, property }: HttpPayloadBody, scope: string[]): string {
    if (bodyKind === "file" && !getTsType(this.#program, property ?? type)) {
      return getTsType(this.#program, type)
        ? this.#types.text(type, scope)
        : this.#types.global("Blob");
    }
    if (property) return this.#types.propertyText(property, scope);
    // `@typespec/http` copies a model without the properties that are not visible.
    const named =
      type.kind === "Model" && !type.name
        ? getEffectiveModelType(this.#program, type, (p) => this.#types.isVisible(p))
        : type;
    return this.#types.text(named, scope);
  }
}

/** How to write the type of `operation`, which `node` declares on its own or as a member. */
const operationPath = (
  node: OperationsNode,
  type: Operation | Interface,
  operation: Operation,
): string => {
  const name = declaredName(node);
  return type.kind === "Operation" ? name : `${name}[${JSON.stringify(operation.name)}]`;
};
