import { getDirectoryPath, getRelativePathFromDirectory, normalizePath } from "@typespec/compiler";
import { type ContentMapperDiagnostic, runContentMapper } from "ts-content-mapper";
import { invalidOption, type RenderOptions, renderOptionsOf } from "./options.ts";
import { type Compilation, compileProject, resolveEntrypoint } from "./project.ts";
import { render } from "./render.ts";

interface Options extends RenderOptions {
  /** Root `.tsp` file of the TypeSpec program, relative to `tsconfig.json`. */
  entrypoint?: string;
}

/** What to render, unless there is a problem with the options. */
interface Project {
  program?: { compilation: Compilation; entrypoint: string; renderOptions: RenderOptions };
}

const DiagnosticCode = {
  Entrypoint: 3,
  InvalidOption: 5,
  Program: 4,
  TypeSpec: 1,
  Unreachable: 2,
} as const;

const EMPTY_MODULE = { extension: ".ts", text: "export {};\n" } as const;

/** A project without types, because of an option that is wrong. */
const failedProject = (code: number, messageText: string, path: string[]) => ({
  configIdentity: `error:${messageText}`,
  optionDiagnostics: [{ code, messageText, path }],
  project: {},
});

// stdout carries the protocol, so nothing that runs in this process may print to it.
console.log = console.info = console.debug = console.error;

runContentMapper<Options, Project>({
  diagnosticSource: "tsp",

  async openProject({ configFileName, options }) {
    const renderOptions = renderOptionsOf(options ?? {});
    const invalid = invalidOption(renderOptions);
    if (invalid) return failedProject(DiagnosticCode.InvalidOption, invalid.error, [invalid.name]);
    const entrypoint = resolveEntrypoint(configFileName, options?.entrypoint);
    if ("error" in entrypoint) {
      const path = options?.entrypoint === undefined ? [] : ["entrypoint"];
      return failedProject(DiagnosticCode.Entrypoint, entrypoint.error, path);
    }
    const compilation = await compileProject(entrypoint.path);
    const baseDir = getDirectoryPath(normalizePath(configFileName));
    const [error] = compilation.errors();
    return {
      configIdentity: `${JSON.stringify(renderOptions)}:${compilation.identity(baseDir)}`,
      project: { program: { compilation, entrypoint: entrypoint.path, renderOptions } },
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
    // A problem with the options is already reported on tsconfig.json.
    if (!project.program) return EMPTY_MODULE;
    const { entrypoint, renderOptions } = project.program;
    let { compilation } = project.program;

    let path = compilation.locate(fileName);
    if (path === undefined || compilation.textOf(path) !== content) {
      const overlay = { path: path ?? normalizePath(fileName), text: content };
      compilation = await compileProject(entrypoint, overlay);
      path = compilation.locate(fileName);
    }
    if (path === undefined) {
      return {
        ...EMPTY_MODULE,
        diagnostics: [
          {
            code: DiagnosticCode.Unreachable,
            length: 0,
            messageText: `This file is not part of the TypeSpec program. Import it from the entry point '${entrypoint}'.`,
            start: 0,
          },
        ],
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
