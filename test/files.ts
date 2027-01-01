import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { onTestFinished } from "vitest";

/** Creates a directory that only exists during the test. It can import what this package can. */
export const createDirectory = (prefix: string): string => {
  const tmp = join(import.meta.dirname, ".tmp");
  mkdirSync(tmp, { recursive: true });
  const dir = mkdtempSync(join(tmp, prefix));
  onTestFinished(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
};

export const writeFiles = (dir: string, files: Record<string, string>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
};
