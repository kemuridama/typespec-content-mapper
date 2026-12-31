import { statSync } from "node:fs";
import {
  type DiagnosticTarget,
  getDirectoryPath,
  getRelativePathFromDirectory,
  getSourceLocation,
  isPathAbsolute,
  normalizePath,
  type Program,
  resolvePath,
  type Type,
} from "@typespec/compiler";
import type { API, ParsedCommandLine } from "typescript/async";
import type { TsType } from "./decorators.ts";
import { importedName } from "./expression.ts";
import { isProjectFile } from "./location.ts";

/** A problem that TypeScript has with the arguments of a `@tsType`. */
export interface TsTypeProblem {
  code: number;
  message: string;
  target: DiagnosticTarget;
  /** The TypeSpec type that has the decorator. */
  type: Type;
}

/** A file that only exists in memory and has the type of one `@tsType`. */
interface Probe {
  /** The TypeSpec type that has the decorator. */
  owner: Type;
  tsType: TsType;
  text: string;
  /** Where the module specifier starts in the first line. */
  specifierStart: number;
}

// The compiler and the mapper can load this package from different paths, so the key is global.
const skipKey = Symbol.for("typespec-content-mapper/skipCheck");

/** Marks a compiler host whose programs are not checked, because `tsc` checks the types itself. */
export const skipCheck = <Host extends object>(host: Host): Host =>
  Object.assign(host, { [skipKey]: true });

export const isCheckSkipped = (program: Program): boolean => skipKey in program.host;

/** Asks TypeScript whether the types exist, with the options of the `tsconfig.json` of the program. */
export const checkTsTypes = async (
  program: Program,
  tsTypes: ReadonlyMap<Type, TsType>,
): Promise<TsTypeProblem[]> => {
  const probes = createProbes(tsTypes);
  const start = projectDirectory(program);
  const configs = start === undefined ? [] : configFiles(start);
  if (probes.size === 0 || configs.length === 0) return [];

  const { API } = await import("typescript/async");
  const api = new API({ cwd: start });
  try {
    const config = await findConfig(api, configs, program);
    if (!config) return [];
    const problems = await runProbes(api, config, probes, []);
    if (problems.length === 0) return [];
    // Any file of the project can declare global types. Loading all of them is slow in a large
    // project, so it only happens when something seems to be missing.
    const files = config.fileNames.filter((file) => /\.[cm]?tsx?$/.test(file));
    return files.length === 0 ? problems : await runProbes(api, config, probes, files);
  } finally {
    await api.close();
  }
};

const createProbes = (tsTypes: ReadonlyMap<Type, TsType>): Map<string, Probe> => {
  const probes = new Map<string, Probe>();
  const seen = new Set<string>();
  for (const [owner, tsType] of tsTypes) {
    const { from, type, typeTarget } = tsType;
    const location = getSourceLocation(typeTarget);
    const directory = getDirectoryPath(normalizePath(location.file.path));
    // The instances of a template share the decorator, and often the type too.
    const key = JSON.stringify([location.file.path, location.pos, type, from]);
    if (seen.has(key)) continue;
    seen.add(key);

    const name = from === undefined ? undefined : importedName(type)?.text;
    const start = name === undefined ? "" : `import type { ${name} } from `;
    const specifier =
      from !== undefined && isPathAbsolute(from)
        ? getRelativePathFromDirectory(directory, from, false).replace(/^(?!\.)/, "./")
        : from;
    const line = name === undefined ? "" : `${start}${JSON.stringify(specifier)};`;
    probes.set(resolvePath(directory, `__tsType${probes.size}.ts`), {
      owner,
      specifierStart: start.length,
      text: `${line}\nexport type Probe = ${type};\n`,
      tsType,
    });
  }
  return probes;
};

const runProbes = async (
  api: API,
  config: ParsedCommandLine,
  probes: ReadonlyMap<string, Probe>,
  files: readonly string[],
): Promise<TsTypeProblem[]> => {
  const { createFileSystemLayer } = await import("typescript/fs");
  const snapshot = await api.createSnapshot({
    createPrograms: [
      {
        compilerOptions: {
          ...config.options,
          allowImportingTsExtensions: true,
          composite: false,
          incremental: false,
          noEmit: true,
          noUnusedLocals: false,
          rewriteRelativeImportExtensions: false,
        },
        rootFiles: [...probes.keys(), ...files],
      },
    ],
    fileSystem: createFileSystemLayer([...probes].map(([name, { text }]) => [name, text])),
  });
  const [program] = snapshot.operation.createdPrograms;
  const found = await Promise.all(
    [...probes].map(async ([name, { owner, specifierStart, tsType }]) => {
      const syntactic = await program.getSyntacticDiagnostics(name);
      const diagnostics =
        syntactic.length > 0 ? syntactic : await program.getSemanticDiagnostics(name);
      return diagnostics.map(({ code, startPosition, text }): TsTypeProblem => {
        const isSpecifier = startPosition?.line === 0 && startPosition.character >= specifierStart;
        const target = (isSpecifier && tsType.fromTarget) || tsType.typeTarget;
        return { code, message: text, target, type: owner };
      });
    }),
  );
  return found.flat();
};

/** The directory of the file that the program starts at. */
const projectDirectory = (program: Program): string | undefined => {
  for (const [path, script] of program.sourceFiles) {
    if (isProjectFile(program, script.file)) {
      return getDirectoryPath(path);
    }
  }
  return undefined;
};

/** Every `tsconfig.json` in `directory` and above, starting with the closest one. */
const configFiles = (directory: string): string[] => {
  const files: string[] = [];
  for (let current = directory; ; current = getDirectoryPath(current)) {
    const file = resolvePath(current, "tsconfig.json");
    if (statSync(file, { throwIfNoEntry: false })?.isFile()) files.push(file);
    if (getDirectoryPath(current) === current) return files;
  }
};

/**
 * Finds the closest configuration that uses this package as a content mapper, also among the
 * references of a `tsconfig.json`. Without one, it is unknown how TypeScript resolves the types.
 */
const findConfig = async (
  api: API,
  configs: readonly string[],
  program: Program,
): Promise<ParsedCommandLine | undefined> => {
  let fallback: ParsedCommandLine | undefined;
  const queue = [...configs];
  const seen = new Set<string>();
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    if (seen.has(file)) continue;
    seen.add(file);
    // One after the other, because the closest one usually is the right one.
    // oxlint-disable-next-line no-await-in-loop
    const config = await api.parseConfigFile(file);
    const entrypoint = mapperEntrypoint(file, config.raw);
    if (entrypoint !== undefined) {
      if (program.sourceFiles.has(entrypoint)) return config;
      fallback ??= config;
    }
    const references = (config.projectReferences ?? []).map(({ path }) =>
      path.endsWith(".json") ? path : resolvePath(path, "tsconfig.json"),
    );
    queue.unshift(
      ...references.filter((path) => statSync(path, { throwIfNoEntry: false })?.isFile()),
    );
  }
  return fallback;
};

/** The `entrypoint` option of this package in a configuration, if it uses this package. */
const mapperEntrypoint = (configFile: string, raw: unknown): string | undefined => {
  const { contentMappers } = (raw ?? {}) as {
    contentMappers?: { package?: string; options?: { entrypoint?: unknown } }[];
  };
  if (!Array.isArray(contentMappers)) return undefined;
  const mapper = contentMappers.find((entry) => entry?.package === "typespec-content-mapper");
  if (!mapper) return undefined;
  const entrypoint = mapper.options?.entrypoint;
  const path = resolvePath(
    getDirectoryPath(normalizePath(configFile)),
    typeof entrypoint === "string" ? entrypoint : "main.tsp",
  );
  return path.endsWith(".tsp") ? path : resolvePath(path, "main.tsp");
};
