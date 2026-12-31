import { createHash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import {
  compile,
  type CompilerHost,
  createSourceFile,
  getDirectoryPath,
  getRelativePathFromDirectory,
  getSourceLocation,
  NodeHost,
  normalizePath,
  type Program,
  resolvePath,
} from "@typespec/compiler";
import { skipCheck } from "./check.ts";

/** An error of the TypeSpec program, located in one of its files. */
export interface SourceError {
  message: string;
  file: string;
  pos: number;
  end: number;
}

/** Unsaved editor content that takes the place of a file on disk. */
interface Overlay {
  path: string;
  text: string;
}

/** Result of compiling the whole TypeSpec program from its entry point. */
export class Compilation {
  readonly program: Program;
  /** The program's own path for the file that it starts at. */
  readonly entrypoint: string | undefined;
  /** Files that can change the result, including those looked up but missing. */
  readonly watchedFiles: string[];
  readonly #lookups: ReadonlySet<string>;

  constructor(program: Program, lookups: ReadonlySet<string>, entrypoint: string) {
    this.program = program;
    this.entrypoint = this.locate(entrypoint);
    this.#lookups = lookups;
    this.watchedFiles = [
      ...new Set([...program.sourceFiles.keys(), ...program.jsSourceFiles.keys(), ...lookups]),
    ]
      .filter((path) => !path.includes("/node_modules/") && !this.#isCompilerFile(path))
      .toSorted();
  }

  #isCompilerFile(path: string): boolean {
    return path.startsWith(`${normalizePath(NodeHost.getExecutionRoot())}/`);
  }

  /** The program's own path for `fileName`, which may be reached through a symlink. */
  locate(fileName: string): string | undefined {
    const path = normalizePath(fileName);
    if (this.program.sourceFiles.has(path)) return path;
    const real = realpath(path);
    return [...this.program.sourceFiles.keys()].find((file) => realpath(file) === real);
  }

  textOf(path: string): string | undefined {
    return this.program.sourceFiles.get(path)?.file.text;
  }

  /** Changes whenever any input of the program changes. Independent of where the project lives. */
  identity(baseDir: string): string {
    const hash = createHash("sha256");
    const inputs = new Map<string, string>();
    for (const path of this.#lookups) inputs.set(path, "missing");
    for (const files of [this.program.sourceFiles, this.program.jsSourceFiles]) {
      for (const [path, script] of files) inputs.set(path, `text:${script.file.text}`);
    }
    const entries = [...inputs].map(
      ([path, text]) => [getRelativePathFromDirectory(baseDir, path, false), text] as const,
    );
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    hash.update(JSON.stringify(entries));
    return hash.digest("hex");
  }

  errors(): SourceError[] {
    return this.program.diagnostics.flatMap((diagnostic) => {
      if (diagnostic.severity !== "error" || typeof diagnostic.target !== "object") return [];
      const location = getSourceLocation(diagnostic.target);
      if (!location) return [];
      return {
        end: location.end,
        file: normalizePath(location.file.path),
        message: `${diagnostic.code}: ${diagnostic.message}`,
        pos: location.pos,
      };
    });
  }
}

/**
 * Compiles the program that starts at `entrypoint`.
 *
 * Types are always resolved from the entry point rather than one file at a time, because the shape
 * of a model can depend on files that its own file does not import.
 */
export const compileProject = async (
  entrypoint: string,
  overlay?: Overlay,
): Promise<Compilation> => {
  const lookups = new Set<string>();
  const track = (path: string) => {
    if (path.endsWith(".tsp") && !path.includes("/node_modules/")) lookups.add(normalizePath(path));
  };
  const host: CompilerHost = skipCheck({
    ...NodeHost,
    async readFile(path) {
      track(path);
      if (overlay && normalizePath(path) === overlay.path) {
        return createSourceFile(overlay.text, path);
      }
      return NodeHost.readFile(path);
    },
    async stat(path) {
      track(path);
      return NodeHost.stat(path);
    },
  });
  return new Compilation(await compile(host, entrypoint, { noEmit: true }), lookups, entrypoint);
};

/** Resolves the `entrypoint` option, which defaults to `main.tsp` next to `tsconfig.json`. */
export const resolveEntrypoint = (
  configFileName: string,
  option: unknown,
): { path: string } | { error: string } => {
  if (option !== undefined && typeof option !== "string") {
    return { error: "'entrypoint' must be a string." };
  }
  let path = resolvePath(getDirectoryPath(normalizePath(configFileName)), option ?? "main.tsp");
  if (statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    path = resolvePath(path, "main.tsp");
  }
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
    return {
      error:
        option === undefined
          ? `TypeSpec entry point '${path}' does not exist. Set the 'entrypoint' option.`
          : `TypeSpec entry point '${path}' does not exist.`,
    };
  }
  return { path };
};

const realpath = (path: string): string => {
  try {
    return normalizePath(realpathSync(path));
  } catch {
    return path;
  }
};
