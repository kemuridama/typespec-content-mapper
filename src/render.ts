import {
  getDirectoryPath,
  getRelativePathFromDirectory,
  getSourceLocation,
  normalizePath,
  type Model,
  type Namespace,
  type Program,
  type Type,
} from "@typespec/compiler";
import { MappedCodeBuilder, stringIndexToPosition, type PositionEncoding } from "ts-content-mapper";

export interface RenderedFile {
  builder: MappedCodeBuilder;
  /** Converts an index in the `.tsp` text to the position encoding of the protocol. */
  position(index: number): number;
}

/**
 * Renders the types declared in `file` as a TypeScript module.
 *
 * Only models with string and numeric properties and references to other models are supported so
 * far. Everything else becomes `unknown`.
 */
export function render(program: Program, file: string, encoding: PositionEncoding): RenderedFile {
  const source = program.sourceFiles.get(file)!.file.text;
  const builder = new MappedCodeBuilder(source, { positionEncoding: encoding });
  const imports = new Map<string, Set<string>>();

  const text = (type: Type): string => {
    if (type.kind === "Scalar") {
      for (let scalar = type; ; scalar = scalar.baseScalar) {
        if (scalar.name === "numeric") return "number";
        if (scalar.name === "string" || scalar.name === "utcDateTime") return "string";
        if (!scalar.baseScalar) return "unknown";
      }
    }
    if (type.kind !== "Model" || !type.name) return "unknown";
    const target = fileOf(type);
    if (!target || target.includes("/node_modules/")) return "unknown";
    if (target !== file) imports.set(target, (imports.get(target) ?? new Set()).add(type.name));
    return type.name;
  };

  for (const model of modelsIn(program.getGlobalNamespaceType())) {
    if (fileOf(model) !== file) continue;
    builder.append(`export interface ${model.name} {\n`);
    for (const { name, optional, type } of model.properties.values()) {
      builder.append(`  ${JSON.stringify(name)}${optional ? "?" : ""}: ${text(type)};\n`);
    }
    builder.append("}\n");
  }
  for (const [target, names] of imports) {
    const path = getRelativePathFromDirectory(getDirectoryPath(file), target, false);
    const specifier = JSON.stringify(path.startsWith(".") ? path : `./${path}`);
    builder.append(`import type { ${[...names].join(", ")} } from ${specifier};\n`);
  }
  builder.append("export {};\n");
  return { builder, position: (index) => stringIndexToPosition(source, index, encoding) };
}

function* modelsIn(namespace: Namespace): Iterable<Model> {
  yield* namespace.models.values();
  for (const child of namespace.namespaces.values()) yield* modelsIn(child);
}

function fileOf(type: Type): string | undefined {
  return type.node && normalizePath(getSourceLocation(type.node).file.path);
}
