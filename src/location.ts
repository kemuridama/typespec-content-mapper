import {
  type DiagnosticTarget,
  getSourceLocation,
  normalizePath,
  type Program,
  type SourceFile,
} from "@typespec/compiler";

/** The path of the file that has `target`. */
export const filePathOf = (target: DiagnosticTarget): string =>
  normalizePath(getSourceLocation(target).file.path);

/** Whether `file` belongs to the project itself, rather than to a library. */
export const isProjectFile = (program: Program, file: SourceFile): boolean =>
  program.getSourceFileLocationContext(file).type === "project";
