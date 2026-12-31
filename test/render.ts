import { join } from "node:path";
import { expect } from "vitest";
import type { RenderOptions } from "../src/options.ts";
import { compileProject } from "../src/project.ts";
import { render } from "../src/render.ts";
import { createDirectory, writeFiles } from "./files.ts";

/** Renders `main.tsp`, or the file named by `target`. */
export const renderFiles = async (
  files: Record<string, string>,
  target = "main.tsp",
  options?: RenderOptions,
): Promise<string> => {
  const dir = createDirectory("render-");
  writeFiles(dir, files);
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

export const renderText = (text: string) => renderFiles({ "main.tsp": text });
