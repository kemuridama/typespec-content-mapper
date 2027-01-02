import { execFile } from "node:child_process";
import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { createDirectory, root, tscPath, writeFiles } from "./files.ts";

export interface Fixture {
  dir: string;
  write(files: Record<string, string>): void;
  /** Runs `tsc` and returns its output, which is empty when there are no errors. */
  tsc(...args: string[]): Promise<string>;
}

/** Creates a project that uses this package, as built in `dist`, through `tsconfig.json`. */
export const createFixture = (files: Record<string, string>): Fixture => {
  const dir = createDirectory("project-");
  const write = (changed: Record<string, string>) => writeFiles(dir, changed);
  mkdirSync(join(dir, "node_modules"));
  symlinkSync(root, join(dir, "node_modules/typespec-content-mapper"), "junction");
  write({
    "package.json": JSON.stringify({ type: "module" }),
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp" }),
    ...files,
  });

  return {
    dir,
    tsc: (...args) =>
      new Promise((done, fail) => {
        const flags = ["--runExternalCode", "--pretty", "false"];
        execFile(
          process.execPath,
          [tscPath, ...args, ...flags],
          { cwd: dir },
          (error, stdout, stderr) => {
            if (error && typeof error.code !== "number") fail(error);
            else done((stdout + stderr).trim());
          },
        );
      }),
    write,
  };
};

/** Removes the indented lines of the output of `tsc`, which explain the error above them. */
export const withoutDetails = (output: string): string => output.replaceAll(/^ .*\n?/gm, "");

export const tsconfig = (options: object | undefined, compilerOptions: object = {}): string =>
  JSON.stringify({
    compilerOptions: {
      incremental: true,
      module: "nodenext",
      outDir: "dist",
      rewriteRelativeImportExtensions: true,
      rootDir: "src",
      strict: true,
      target: "es2024",
      types: [],
      ...compilerOptions,
    },
    contentMappers: [{ package: "typespec-content-mapper", ...(options && { options }) }],
    include: ["src"],
  });
