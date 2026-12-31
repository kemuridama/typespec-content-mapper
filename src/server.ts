import { getDirectoryPath, getRelativePathFromDirectory, normalizePath } from "@typespec/compiler";
import { type ContentMapperDiagnostic, runContentMapper } from "ts-content-mapper";
import { type Compilation, compileProject, resolveEntrypoint } from "./project.ts";
import { DECLARATION_KINDS, PATH_STYLES, render, type RenderOptions } from "./render.ts";

interface Options extends RenderOptions {
  /** Root `.tsp` file of the TypeSpec program, relative to `tsconfig.json`. */
  entrypoint?: string;
}

interface Project {
  renderOptions: RenderOptions;
  entrypoint?: string;
  compilation?: Compilation;
}

const DiagnosticCode = {
  Entrypoint: 3,
  InvalidOption: 5,
  Program: 4,
  TypeSpec: 1,
  Unreachable: 2,
} as const;

const invalidOption = (
  options: Required<RenderOptions>,
): { name: string; error: string } | undefined => {
  const choices = { declarationKind: DECLARATION_KINDS, pathStyle: PATH_STYLES } as const;
  for (const name of ["declarationKind", "pathStyle"] as const) {
    const values: readonly string[] = choices[name];
    if (!values.includes(options[name])) {
      const list = values.map((value) => `'${value}'`).join(" or ");
      return { error: `'${name}' must be ${list}.`, name };
    }
  }
  for (const name of ["readonlyProperties", "readonlyArrays"] as const) {
    if (typeof options[name] !== "boolean") {
      return { error: `'${name}' must be true or false.`, name };
    }
  }
  return undefined;
};

// stdout carries the protocol, so nothing that runs in this process may print to it.
console.log = console.info = console.debug = console.error;

runContentMapper<Options, Project>({
  diagnosticSource: "tsp",

  async openProject({ configFileName, options }) {
    const {
      declarationKind = "interface",
      pathStyle = "braces",
      readonlyProperties = false,
      readonlyArrays = false,
    } = options ?? {};
    const renderOptions = { declarationKind, pathStyle, readonlyArrays, readonlyProperties };
    const invalid = invalidOption(renderOptions);
    if (invalid) {
      return {
        configIdentity: `error:${invalid.error}`,
        optionDiagnostics: [
          {
            code: DiagnosticCode.InvalidOption,
            messageText: invalid.error,
            path: [invalid.name],
          },
        ],
        project: { renderOptions: {} },
      };
    }
    const entrypoint = resolveEntrypoint(configFileName, options?.entrypoint);
    if ("error" in entrypoint) {
      return {
        configIdentity: `error:${entrypoint.error}`,
        optionDiagnostics: [
          {
            code: DiagnosticCode.Entrypoint,
            messageText: entrypoint.error,
            path: options?.entrypoint === undefined ? [] : ["entrypoint"],
          },
        ],
        project: { renderOptions },
      };
    }
    const compilation = await compileProject(entrypoint.path);
    const baseDir = getDirectoryPath(normalizePath(configFileName));
    const [error] = compilation.errors();
    return {
      configIdentity: `${JSON.stringify(renderOptions)}:${compilation.identity(baseDir)}`,
      project: { compilation, entrypoint: entrypoint.path, renderOptions },
      watchedFiles: compilation.watchedFiles,
      // Each error is reported in its own file too, but only if TypeScript loads that file.
      ...(error && {
        optionDiagnostics: [
          {
            code: DiagnosticCode.Program,
            messageText: `The TypeSpec program has errors, starting in '${getRelativePathFromDirectory(baseDir, error.file, false)}': ${error.message}`,
            path: [],
          },
        ],
      }),
    };
  },

  async transform({ fileName, content }, { project, positionEncoding }) {
    const { renderOptions, entrypoint } = project;
    let { compilation } = project;
    // A problem with the options is already reported on tsconfig.json.
    if (!entrypoint || !compilation) return { extension: ".ts", text: "export {};\n" };

    let path = compilation.locate(fileName);
    if (path === undefined || compilation.textOf(path) !== content) {
      const overlay = { path: path ?? normalizePath(fileName), text: content };
      compilation = await compileProject(entrypoint, overlay);
      path = compilation.locate(fileName);
    }
    if (path === undefined) {
      return {
        diagnostics: [
          {
            code: DiagnosticCode.Unreachable,
            length: 0,
            messageText: `This file is not part of the TypeSpec program. Import it from the entry point '${entrypoint}'.`,
            start: 0,
          },
        ],
        extension: ".ts",
        text: "export {};\n",
      };
    }

    const { builder, position } = render(
      compilation.program,
      path,
      positionEncoding,
      renderOptions,
      compilation.entrypoint,
    );
    const diagnostics = compilation
      .errors()
      .filter((error) => error.file === path)
      .map((error): ContentMapperDiagnostic => ({
        code: DiagnosticCode.TypeSpec,
        length: position(error.end) - position(error.pos),
        messageText: error.message,
        start: position(error.pos),
      }));
    return { ...builder.build(".ts"), diagnostics };
  },
});
