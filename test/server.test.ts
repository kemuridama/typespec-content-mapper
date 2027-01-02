import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, onTestFinished, test } from "vitest";
import { createDirectory, writeFiles } from "./files.ts";

const server = resolve(import.meta.dirname, "../dist/server.js");

// TypeScript only waits about 5 seconds for this answer.
test("answers initialize without loading the TypeSpec compiler", async () => {
  const dir = createDirectory("server-");
  writeFiles(dir, {
    "block-compiler.mjs": `
      import { registerHooks } from "node:module";
      registerHooks({
        resolve(specifier, context, next) {
          if (specifier.startsWith("@typespec/")) throw new Error("loaded " + specifier);
          return next(specifier, context);
        },
      });
    `,
  });
  const preload = pathToFileURL(join(dir, "block-compiler.mjs")).href;
  const child = spawn(process.execPath, ["--import", preload, server]);
  onTestFinished(() => void child.kill());

  let output = "";
  const answered = new Promise<void>((done) => {
    const receive = (data: Buffer) => {
      output += data.toString();
      if (output.includes('"jsonrpc"')) done();
    };
    child.stdout.on("data", receive);
    child.stderr.on("data", receive);
    child.on("close", () => done());
  });
  const params = { positionEncodings: ["utf-16"] };
  const text = JSON.stringify({ id: 1, jsonrpc: "2.0", method: "initialize", params });
  child.stdin.write(`Content-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);

  await answered;
  expect(output).toContain('"diagnosticSource":"tsp"');
});
