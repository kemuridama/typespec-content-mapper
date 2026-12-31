import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, onTestFinished } from "vitest";
import { compileProject } from "../src/project.ts";
import { render, type DeclarationKind } from "../src/render.ts";

/** Renders `main.tsp`, or the file named by `target`. */
export async function renderFiles(
  files: Record<string, string>,
  target = "main.tsp",
  declarationKind?: DeclarationKind,
): Promise<string> {
  const tmp = join(import.meta.dirname, ".tmp");
  mkdirSync(tmp, { recursive: true });
  const dir = mkdtempSync(join(tmp, "render-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const compilation = await compileProject(join(dir, "main.tsp"));
  expect(compilation.program.diagnostics.map((d) => `${d.code}: ${d.message}`)).toEqual([]);
  const file = compilation.locate(join(dir, target))!;
  return render(compilation.program, file, "utf-16", declarationKind).builder.text.replace(
    /export \{\};\n$/,
    "",
  );
}

export const renderText = (text: string) => renderFiles({ "main.tsp": text });
