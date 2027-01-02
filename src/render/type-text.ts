import {
  type EncodeData,
  type Enum,
  type EnumMember,
  getDiscriminatedUnion,
  getDiscriminator,
  getEncode,
  isNeverType,
  type Model,
  type ModelProperty,
  type Program,
  resolveEncodedEnumMemberValue,
  resolveEncodedName,
  type Scalar,
  type Type,
  type Union,
  type UnionVariant,
} from "@typespec/compiler";
import { getTsType } from "../decorators.ts";
import { baseNameOf, discriminatedModels } from "../discriminator.ts";
import { httpPartType, isHttpFile, isVisible, type Visibility } from "../http.ts";
import { filePathOf } from "../location.ts";
import { patchedFrom } from "../merge-patch.ts";
import {
  type DeclarationNode,
  declarationPath,
  type ModuleNames,
  type NamedType,
  propertyKey,
  tsName,
} from "../names.ts";
import { externalMessage, inlineOneof, isOneof, jsonName, LONG_INTEGERS } from "../protobuf.ts";
import type { Imports } from "./imports.ts";
import type { RenderedModule } from "./module.ts";
import { arrayOf, objectOf, unionOf } from "./text.ts";
import { additionalType, closestBuiltIn, elementType, isBuiltIn, mappedScalar } from "./types.ts";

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
export interface ObjectShape {
  properties: ModelProperty[];
  /** Value type of additional properties. */
  additional?: Type;
  /** A base model that has a name in the generated module. */
  base?: Model;
}

/**
 * How the types are part of a change to something: with all properties `optional`, or as a `merge`
 * patch, where `null` also removes those that were optional already.
 */
type PatchKind = "optional" | "merge";

/** Types as they are with one visibility, in one representation. */
interface View {
  /** Whether the types are messages in the JSON representation of Protobuf. */
  isProtobuf: boolean;
  /** `undefined` for all properties, no matter their `@visibility`. */
  visibility: Visibility | undefined;
  patch: PatchKind | undefined;
  /** Types being written out in place, to notice recursion. */
  expanding: Set<Type>;
  /** Names of the aliases for types that contain themselves. */
  recursive: Map<Type, string>;
  /** Names of the aliases for exported types that a nested namespace hides, by type or path. */
  hidden: Map<Type | string, string>;
}

/** Turns TypeSpec types into the text of TypeScript types. */
export class TypeText {
  readonly #module: RenderedModule;
  readonly #program: Program;
  readonly #names: ModuleNames;
  readonly #imports: Imports;
  /** Written in front of each property, either `readonly ` or nothing. */
  readonly propertyModifier: string;
  /** The same for each array and tuple. */
  readonly #arrayModifier: string;
  readonly #views = new Map<string, View>();
  /** How types are written at the moment. */
  #view: View;
  /** Module-private aliases, in the order they are requested. */
  readonly #aliases: { name: string; text: () => string }[] = [];
  /** The variants that the properties of a message with an inline `oneof` are made from. */
  readonly #oneofFields = new Map<ModelProperty, UnionVariant>();
  /** Parameters that are a whole request body with the contents of a file. */
  readonly #fileBodies = new Set<ModelProperty>();
  /** Parameters with a change to something, and those among them that are a property of it. */
  readonly #patches = new Set<ModelProperty>();
  readonly #patched = new Set<ModelProperty>();
  /** Properties that are not in the body of a request, so that a change has to include them. */
  readonly #metadata = new Set<ModelProperty>();
  /** Whether the names of the utility types are free, once something needs them. */
  #hasUtilities: boolean | undefined;
  /** Name of the type parameter in mapped types, once it is needed. */
  #key: string | undefined;
  /** How to write the global classes that are used, by their name. */
  readonly #globals = new Map<string, string>();

  constructor(module: RenderedModule, imports: Imports) {
    this.#module = module;
    this.#program = module.program;
    this.#names = module.names;
    this.#imports = imports;
    this.propertyModifier = module.options.readonlyProperties ? "readonly " : "";
    this.#arrayModifier = module.options.readonlyArrays ? "readonly " : "";
    this.#view = this.#viewOf(undefined, false, undefined);
  }

  get visibility(): Visibility | undefined {
    return this.#view.visibility;
  }

  get isProtobuf(): boolean {
    return this.#view.isProtobuf;
  }

  /** Makes the type of `property` the contents of a file, which are not JSON. */
  addFileBody(property: ModelProperty): void {
    this.#fileBodies.add(property);
  }

  /**
   * Makes `properties` optional, as well as everything inside of them and inside of the property
   * that is a whole `body`. This leaves out `metadata`.
   */
  addPatch(
    properties: ModelProperty[],
    metadata: Iterable<ModelProperty>,
    body?: ModelProperty,
  ): void {
    for (const property of metadata) this.#metadata.add(property);
    for (const property of properties) this.#patched.add(property);
    for (const property of body ? [body] : properties) this.#patches.add(property);
  }

  /** Whether `property` is part of a change, instead of something complete. */
  isPatched(property: ModelProperty): boolean {
    return this.#patched.has(property);
  }

  isOptional(property: ModelProperty): boolean {
    return property.optional || this.#patched.has(property);
  }

  /** Whether `Omit`, `Partial` and `Pick` are those of TypeScript. */
  get hasUtilities(): boolean {
    this.#hasUtilities ??= ["Omit", "Partial", "Pick"].every(
      (name) => this.#names.unique(name) === name,
    );
    return this.#hasUtilities;
  }

  /** The property `name` of `owner` with another type, which stays the same property for editors. */
  changedProperty(
    owner: string,
    name: string,
    text: string,
    modifier: "" | "?" | "-?" = "",
  ): string {
    this.#key ??= this.#names.unique("K");
    return `{ [${this.#key} in keyof Pick<${owner}, ${name}>]${modifier}: ${text} }`;
  }

  /** What `property` has the documentation of. */
  documentedBy(property: ModelProperty): ModelProperty | UnionVariant {
    return this.#oneofFields.get(property) ?? property;
  }

  /** One member of an object type that is written in place. */
  member(name: string, text: string, isOptional = false): string {
    return `${this.propertyModifier}${propertyKey(name)}${isOptional ? "?" : ""}: ${text}`;
  }

  /** Writes the aliases that the text so far refers to. */
  writeAliases(): void {
    // Writing an alias can request more of them, which this loop also visits.
    for (const { name, text } of this.#aliases) {
      this.#module.output.write(`type ${name} = ${text()};\n`);
    }
  }

  #viewOf(
    visibility: Visibility | undefined,
    isProtobuf: boolean,
    patch: PatchKind | undefined,
  ): View {
    const key = `${visibility}/${isProtobuf}/${patch}`;
    const view = this.#views.get(key) ?? {
      expanding: new Set(),
      hidden: new Map(),
      isProtobuf,
      patch,
      recursive: new Map(),
      visibility,
    };
    this.#views.set(key, view);
    return view;
  }

  /** Runs `write` with the properties that `visibility` leaves. */
  seenWith<T>(
    visibility: Visibility | undefined,
    write: () => T,
    isProtobuf = this.#view.isProtobuf,
    patch?: PatchKind,
  ): T {
    const outer = this.#view;
    this.#view = this.#viewOf(visibility, isProtobuf, patch);
    try {
      return write();
    } finally {
      this.#view = outer;
    }
  }

  isVisible(property: ModelProperty): boolean {
    const { visibility } = this.#view;
    return visibility === undefined || isVisible(this.#program, property, visibility);
  }

  /** How `type` is written where it is used: by name when it has one, or else in place. */
  text(type: Type, scope: string[]): string {
    const { patch, visibility } = this.#view;
    if (patch) {
      if (this.#hasPatch(type)) return this.definition(type, scope);
      return this.seenWith(visibility, () => this.text(type, scope));
    }
    if (visibility !== undefined && !this.#module.visibilities.isAffected(type, visibility)) {
      return this.seenWith(undefined, () => this.text(type, scope));
    }
    const hasName =
      visibility === undefined || this.#module.visibilities.variantsOf(type).has(visibility);
    if (hasName && this.#module.isExported(type)) return this.reference(type as NamedType, scope);
    return this.definition(type, scope);
  }

  /** Whether a change can have only a part of `type`. Arrays are always replaced. */
  #hasPatch(type: Type): boolean {
    if (getTsType(this.#program, type) || patchedFrom(this.#program, type)) return false;
    if (type.kind === "Union") {
      return [...type.variants.values()].some((variant) => this.#hasPatch(variant.type));
    }
    return type.kind === "Model" && !elementType(type);
  }

  /** What `type` stands for, ignoring its own name. */
  definition(type: Type, scope: string[]): string {
    const tsType = getTsType(this.#program, type);
    if (tsType) return this.#imports.tsType(tsType);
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
        return this.propertyText(type, scope);
      case "UnionVariant":
        return this.text(type.type, scope);
      case "Tuple":
        return `${this.#arrayModifier}[${type.values.map((value) => this.text(value, scope)).join(", ")}]`;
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
      return this.text(type, scope);
    }
    return this.global("File");
  }

  /** A global class. Another type of the module can have the same name. */
  global(name: string): string {
    const known = this.#globals.get(name);
    if (known) return known;
    const text =
      this.#names.unique(name) === name ? name : `InstanceType<typeof globalThis.${name}>`;
    this.#globals.set(name, text);
    return text;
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
      return this.#alias(
        recursive,
        type,
        tsName(`${type.name || "Anonymous"}${this.#view.patch ? "Patch" : ""}`),
        () => write([]),
      );
    }
    const text = write(scope);
    return recursive.get(type) ?? text;
  }

  #alias<K>(names: Map<K, string>, key: K, base: string, text: () => string): string {
    const name = this.#names.unique(base);
    names.set(key, name);
    const { isProtobuf, patch, visibility } = this.#view;
    this.#aliases.push({ name, text: () => this.seenWith(visibility, text, isProtobuf, patch) });
    return name;
  }

  #modelOrUnion(model: Model, scope: string[]): string {
    const members = discriminatedModels(this.#program, model);
    if (!members) return this.#model(model, scope);
    return unionOf(members.map((member) => this.text(member, scope)));
  }

  #model(model: Model, scope: string[]): string {
    const element = elementType(model);
    if (element) return `${this.#arrayModifier}${arrayOf(this.text(element, scope))}`;
    const shape = this.objectShape(model, false);
    const original = patchedFrom(this.#program, model);
    if (original || this.#view.patch) {
      return this.#patch(model, (original ?? model) as Model, shape, scope);
    }
    const members = shape.properties.map((property) =>
      this.member(
        this.propertyName(property),
        this.propertyText(property, scope),
        property.optional,
      ),
    );
    if (shape.additional) members.push(this.indexSignature(shape, scope));
    const text = objectOf(members);
    return shape.base ? `${this.baseName(shape.base, scope)} & ${text}` : text;
  }

  /**
   * A change to `original`, where `model` is either a copy of it with what can change or the same
   * model. Based on the original type when that has a name, so that renaming a property reaches both.
   */
  #patch(model: Model, original: Model, shape: ObjectShape, scope: string[]): string {
    const properties = shape.properties.map((property) => {
      const isCopy = model !== original && model.properties.get(property.name) === property;
      const change = isCopy
        ? { isOptional: property.optional, text: this.propertyText(property, scope) }
        : this.#patchedProperty(property, scope);
      return { ...change, name: this.propertyName(property) };
    });
    const canRefer = !shape.additional && !shape.base && this.#module.isExported(original);
    if (!canRefer || !this.hasUtilities) {
      const members = properties.map(({ isOptional, name, text }) =>
        this.member(name, text, isOptional),
      );
      if (shape.additional) members.push(this.indexSignature(shape, scope));
      const text = objectOf(members);
      return shape.base ? `${this.baseName(shape.base, scope)} & ${text}` : text;
    }

    const [all, before] = this.seenWith(undefined, () => {
      const known = this.objectShape(original, false).properties.map(
        (property) =>
          [
            this.propertyName(property),
            { isOptional: property.optional, text: this.propertyText(property, scope) },
          ] as const,
      );
      return [this.baseName(original, scope), new Map(known)];
    });
    const same: string[] = [];
    const optional: string[] = [];
    const changed: string[] = [];
    let isSame = properties.length === before.size;
    for (const { isOptional, name, text } of properties) {
      const known = before.get(name);
      const key = JSON.stringify(name);
      if (known?.isOptional !== isOptional || known.text !== text) isSame = false;
      if (known?.text === text && (isOptional || !known.isOptional)) {
        (isOptional ? optional : same).push(key);
      } else {
        const modifier = isOptional ? "?" : "-?";
        changed.push(
          this.changedProperty(all, key, text, known?.isOptional === isOptional ? "" : modifier),
        );
      }
    }
    if (isSame) return all;
    const parts = [
      ...(same.length > 0 ? [`Pick<${all}, ${unionOf(same)}>`] : []),
      ...(optional.length > 0 ? [`Partial<Pick<${all}, ${unionOf(optional)}>>`] : []),
      ...changed,
    ];
    return parts.length > 0 ? parts.join(" & ") : "{}";
  }

  /** `property` in a change. A merge patch does not have a copy of the properties of base models. */
  #patchedProperty(
    property: ModelProperty,
    scope: string[],
  ): { isOptional: boolean; text: string } {
    const { isProtobuf, patch = "merge", visibility } = this.#view;
    const text = this.seenWith(
      visibility,
      () => this.propertyText(property, scope),
      isProtobuf,
      patch,
    );
    if (this.#metadata.has(property)) return { isOptional: property.optional, text };
    if (patch === "optional") return { isOptional: true, text };
    const discriminator = property.model && getDiscriminator(this.#program, property.model);
    const isErasable = property.optional || property.defaultValue !== undefined;
    return {
      isOptional: discriminator?.propertyName !== property.name,
      text: isErasable ? unionOf([text, "null"]) : text,
    };
  }

  /** What `model` consists of. With `allowBase`, an exported base model is kept as a name. */
  objectShape(model: Model, allowBase: boolean): ObjectShape {
    const additional = additionalType(model);
    const chain = [model];
    let base = model.baseModel;
    const isKept = (candidate: Model) =>
      getTsType(this.#program, candidate) !== undefined ||
      // An index signature has to cover inherited properties too, so those models are flattened.
      (allowBase && !additional && this.#module.isExported(candidate));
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
      (property) => !isNeverType(property.type) && this.isVisible(property),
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
  baseName(base: Model, scope: string[]): string {
    if (this.#module.isExported(base)) {
      const isUnion = discriminatedModels(this.#program, base) !== undefined;
      const name = isUnion ? baseNameOf(this.#program, base.node as DeclarationNode) : undefined;
      return this.reference(base, scope, name);
    }
    return (
      this.#view.hidden.get(base) ??
      this.#alias(this.#view.hidden, base, tsName(base.name || "Base"), () =>
        this.definition(base, []),
      )
    );
  }

  /** TypeScript requires the index signature to accept the declared properties as well. */
  indexSignature(shape: ObjectShape, scope: string[]): string {
    const values = new Set([this.text(shape.additional!, scope)]);
    for (const property of shape.properties) {
      values.add(this.propertyText(property, scope));
      if (property.optional || this.#view.patch) values.add("undefined");
    }
    return `${this.propertyModifier}[key: string]: ${values.has("unknown") ? "unknown" : [...values].join(" | ")}`;
  }

  #union(union: Union, scope: string[]): string {
    const [discriminated] = getDiscriminatedUnion(this.#program, union);
    if (discriminated?.options.envelope === "object") {
      const { discriminatorPropertyName, envelopePropertyName } = discriminated.options;
      const envelope = (kind: string, value: Type) =>
        objectOf([
          this.member(discriminatorPropertyName, kind),
          this.member(envelopePropertyName, this.text(value, scope)),
        ]);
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
      const fields = variants.map(({ name, type }) =>
        this.member(jsonName(String(name)), this.text(type, scope), true),
      );
      return objectOf(fields);
    }
    return unionOf(variants.map(({ type }) => this.text(type, scope)));
  }

  #scalar(scalar: Scalar, scope: string[]): string {
    const mapped = mappedScalar(this.#program, scalar);
    if (mapped) return this.text(mapped, scope);
    if (this.#view.isProtobuf && LONG_INTEGERS.has(closestBuiltIn(scalar).name)) return "string";
    for (let current: Scalar | undefined = scalar; current; current = current.baseScalar) {
      const encode = getEncode(this.#program, current);
      if (encode) return this.text(encode.type, scope);
      const builtIn = isBuiltIn(current) && SCALARS.get(current.name);
      if (builtIn) return builtIn;
    }
    return "unknown";
  }

  #enum(type: Enum): string {
    return unionOf([...type.members.values()].map((member) => this.#literal(member)));
  }

  #literal(member: EnumMember): string {
    return JSON.stringify(this.memberValue(member));
  }

  memberValue(member: EnumMember): string | number {
    // The value is only the number of the name in Protobuf.
    if (this.#view.isProtobuf) return member.name;
    return resolveEncodedEnumMemberValue(this.#program, member, JSON_MIME_TYPE);
  }

  /** The name of `property` in JSON. */
  propertyName(property: ModelProperty): string {
    if (this.#view.isProtobuf) return jsonName(property.name);
    return resolveEncodedName(this.#program, property, JSON_MIME_TYPE);
  }

  /** The type of `property`, including what its own decorators say about it. */
  propertyText(property: ModelProperty, scope: string[]): string {
    const { isProtobuf, patch, visibility } = this.#view;
    if (!patch && this.#patches.has(property)) {
      const write = () => this.propertyText(property, scope);
      return this.seenWith(visibility, write, isProtobuf, "optional");
    }
    const tsType = getTsType(this.#program, property);
    if (tsType) return this.#imports.tsType(tsType);
    if (this.#fileBodies.has(property) && !getTsType(this.#program, property.type)) {
      return this.global("Blob");
    }
    const encode = getEncode(this.#program, property);
    return encode ? this.#encoded(property.type, encode, scope) : this.text(property.type, scope);
  }

  /** `@encode` on a property applies to its value, but not to the likes of `null` next to it. */
  #encoded(type: Type, encode: EncodeData, scope: string[]): string {
    if (type.kind === "Union") {
      return unionOf([...type.variants.values()].map((v) => this.#encoded(v.type, encode, scope)));
    }
    const applies =
      type.kind === "Scalar"
        ? !mappedScalar(this.#program, type)
        : type.kind === "Model" && !getTsType(this.#program, type) && elementType(type);
    return this.text(applies ? encode.type : type, scope);
  }

  /** Refers to `type`, or to what is declared next to it as `name`. */
  reference(type: NamedType, scope: string[], name?: string): string {
    const path = declarationPath(type.node as DeclarationNode);
    const { visibility } = this.#view;
    const variant =
      visibility === undefined
        ? undefined
        : this.#module.visibilities.variantsOf(type).get(visibility);
    const other = name ?? variant;
    if (other) path.splice(-1, 1, other);
    return (
      this.pathText(path, filePathOf(type.node!), scope) ??
      this.#view.hidden.get(path.join(".")) ??
      this.#alias(this.#view.hidden, path.join("."), path.at(-1)!, () => path.join("."))
    );
  }

  /** How to write a declaration of `file`, or `undefined` when the namespace `scope` hides it. */
  pathText(path: string[], file: string, scope: string[]): string | undefined {
    if (file === this.#module.file) return this.#names.resolve(path, scope);
    const [root, ...rest] = path;
    return [this.#names.import(this.#imports.specifier(file), root!).local, ...rest].join(".");
  }
}
