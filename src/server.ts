import { getDirectoryPath, getRelativePathFromDirectory, normalizePath } from "@typespec/compiler";
import { runContentMapper, type ContentMapperDiagnostic } from "ts-content-mapper";
import { compileProject, resolveEntrypoint, type Compilation } from "./project.ts";
import { render } from "./render.ts";

interface Options {
  /** Root `.tsp` file of the TypeSpec program, relative to `tsconfig.json`. */
  entrypoint?: string;
}

interface Project {
  entrypoint?: string;
  compilation?: Compilation;
}

const DiagnosticCode = { TypeSpec: 1, Unreachable: 2, Entrypoint: 3, Program: 4 } as const;

// stdout carries the protocol, so nothing that runs in this process may print to it.
console.log = console.info = console.debug = console.error;

runContentMapper<Options, Project>({
  diagnosticSource: "tsp",

  async openProject({ configFileName, options }) {
    const entrypoint = resolveEntrypoint(configFileName, options?.entrypoint);
    if ("error" in entrypoint) {
      return {
        project: {},
        configIdentity: `error:${entrypoint.error}`,
        optionDiagnostics: [
          {
            path: options?.entrypoint === undefined ? [] : ["entrypoint"],
            messageText: entrypoint.error,
            code: DiagnosticCode.Entrypoint,
          },
        ],
      };
    }
    const compilation = await compileProject(entrypoint.path);
    const baseDir = getDirectoryPath(normalizePath(configFileName));
    const [error] = compilation.errors();
    return {
      project: { entrypoint: entrypoint.path, compilation },
      configIdentity: compilation.identity(baseDir),
      watchedFiles: compilation.watchedFiles,
      // Each error is reported in its own file too, but only if TypeScript loads that file.
      ...(error && {
        optionDiagnostics: [
          {
            path: [],
            messageText: `The TypeSpec program has errors, starting in '${getRelativePathFromDirectory(baseDir, error.file, false)}': ${error.message}`,
            code: DiagnosticCode.Program,
          },
        ],
      }),
    };
  },

  async transform({ fileName, content }, { project, positionEncoding }) {
    const { entrypoint } = project;
    let { compilation } = project;
    // The entry point problem is already reported on tsconfig.json.
    if (!entrypoint || !compilation) return { text: "export {};\n", extension: ".ts" };

    let path = compilation.locate(fileName);
    if (path === undefined || compilation.textOf(path) !== content) {
      const overlay = { path: path ?? normalizePath(fileName), text: content };
      compilation = await compileProject(entrypoint, overlay);
      path = compilation.locate(fileName);
    }
    if (path === undefined) {
      return {
        text: "export {};\n",
        extension: ".ts",
        diagnostics: [
          {
            messageText: `This file is not part of the TypeSpec program. Import it from the entry point '${entrypoint}'.`,
            start: 0,
            length: 0,
            code: DiagnosticCode.Unreachable,
          },
        ],
      };
    }

    const { builder, position } = render(compilation.program, path, positionEncoding);
    const diagnostics = compilation
      .errors()
      .filter((error) => error.file === path)
      .map((error): ContentMapperDiagnostic => ({
        messageText: error.message,
        start: position(error.pos),
        length: position(error.end) - position(error.pos),
        code: DiagnosticCode.TypeSpec,
      }));
    return { ...builder.build(".ts"), diagnostics };
  },
});
