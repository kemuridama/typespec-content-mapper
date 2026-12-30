import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { onTestFinished } from "vitest";

const root = resolve(import.meta.dirname, "..");
const tsc = join(root, "node_modules/typescript/bin/tsc");

export interface Fixture {
  dir: string;
  write(files: Record<string, string>): void;
  /** Runs `tsc` and returns its output, which is empty when there are no errors. */
  tsc(...args: string[]): Promise<string>;
}

/** Creates a project that uses this package, as built in `dist`, through `tsconfig.json`. */
export function createFixture(files: Record<string, string>): Fixture {
  mkdirSync(join(root, "test/.tmp"), { recursive: true });
  const dir = mkdtempSync(join(root, "test/.tmp/project-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

  const write = (changed: Record<string, string>) => {
    for (const [name, text] of Object.entries(changed)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
  };
  mkdirSync(join(dir, "node_modules/@kemuridama"), { recursive: true });
  symlinkSync(root, join(dir, "node_modules/@kemuridama/typespec-content-mapper"), "junction");
  write({
    "package.json": JSON.stringify({ type: "module" }),
    "tsconfig.json": tsconfig({ entrypoint: "src/main.tsp" }),
    ...files,
  });

  return {
    dir,
    write,
    tsc: (...args) =>
      new Promise((done, fail) => {
        const flags = ["--runExternalCode", "--pretty", "false"];
        execFile(
          process.execPath,
          [tsc, ...args, ...flags],
          { cwd: dir },
          (error, stdout, stderr) => {
            if (error && typeof error.code !== "number") fail(error);
            else done((stdout + stderr).trim());
          },
        );
      }),
  };
}

export function tsconfig(options: object | undefined, compilerOptions: object = {}): string {
  return JSON.stringify({
    compilerOptions: {
      strict: true,
      module: "nodenext",
      target: "es2024",
      types: [],
      rootDir: "src",
      outDir: "dist",
      incremental: true,
      rewriteRelativeImportExtensions: true,
      ...compilerOptions,
    },
    contentMappers: [
      { package: "@kemuridama/typespec-content-mapper", ...(options && { options }) },
    ],
    include: ["src"],
  });
}
