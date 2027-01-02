import { join } from "node:path";
import { expect } from "vitest";
import type { RenderOptions } from "../src/options.ts";
import { compileProject } from "../src/project.ts";
import { render } from "../src/render.ts";
import { createDirectory, writeFiles } from "./files.ts";

const renderDirectory = async (
  dir: string,
  target: string,
  options?: RenderOptions,
): Promise<string> => {
  const compilation = await compileProject(join(dir, "main.tsp"));
  expect(compilation.program.diagnostics.map((d) => `${d.code}: ${d.message}`)).toEqual([]);
  const file = compilation.locate(join(dir, target))!;
  return render(
    compilation.program,
    file,
    "utf-16",
    options,
    compilation.entrypoint,
  ).builder.text.replace(/export \{\};\n$/, "");
};

/** Renders `main.tsp`, or the file named by `target`. */
export const renderFiles = async (
  files: Record<string, string>,
  target = "main.tsp",
  options?: RenderOptions,
): Promise<string> => {
  const dir = createDirectory("render-");
  writeFiles(dir, files);
  return renderDirectory(dir, target, options);
};

export const renderText = (text: string, options?: RenderOptions) =>
  renderFiles({ "main.tsp": text }, "main.tsp", options);

/** Renders `main.tsp`, or the file named by `target`, of a directory in `test/fixtures`. */
export const renderFixture = (name: string, target = "main.tsp", options?: RenderOptions) =>
  renderDirectory(join(import.meta.dirname, "fixtures", name), target, options);

/** The lines that match, without their indentation. */
export const matchingLines = (text: string, pattern: RegExp): string[] =>
  text
    .split("\n")
    .filter((line) => pattern.test(line))
    .map((line) => line.trim());

/** The types of the responses of each operation. */
export const responseLines = (text: string) => matchingLines(text, /^ +(output|error): /);

/** Leaves out the aliases for the members of operations, and the list of all operations. */
export const withoutOperationAliases = (text: string): string =>
  text
    .replace(/\/\*\* All operations of the program[^]*?\n\}\n/, "")
    .split("\n")
    .filter((line) => !/^export type .*\["/.test(line))
    .join("\n");
