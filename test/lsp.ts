import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { onTestFinished } from "vitest";
import { tscPath } from "./files.ts";
import { createFixture } from "./fixture.ts";

interface Position {
  line: number;
  character: number;
}
interface Range {
  start: Position;
  end: Position;
}
interface Location {
  uri: string;
  range: Range;
}

/** Drives the language server of TypeScript the way an editor does. */
class LanguageServer {
  readonly #dir: string;
  readonly #child;
  readonly #pending = new Map<number, (message: any) => void>();
  readonly #texts = new Map<string, string>();
  #buffer = Buffer.alloc(0);
  #id = 0;
  #version = 1;

  private constructor(dir: string) {
    this.#dir = dir;
    this.#child = spawn(process.execPath, [tscPath, "--lsp", "--stdio"], {
      cwd: dir,
      stdio: ["pipe", "pipe", "ignore"],
    });
    this.#child.stdout.on("data", (data: Buffer) => this.#receive(data));
  }

  static async start(dir: string): Promise<LanguageServer> {
    const server = new LanguageServer(dir);
    onTestFinished(() => void server.#child.kill());
    await server.#request("initialize", {
      capabilities: { textDocument: { diagnostic: {}, rename: { prepareSupport: true } } },
      initializationOptions: { runExternalCode: true },
      processId: null,
      rootUri: pathToFileURL(dir).href,
    });
    server.#send({ method: "initialized", params: {} });
    return server;
  }

  open(file: string): void {
    const text = readFileSync(join(this.#dir, file), "utf8");
    this.#texts.set(file, text);
    const languageId = file.endsWith(".tsp") ? "typespec" : "typescript";
    const textDocument = { languageId, text, uri: this.#uri(file), version: 1 };
    this.#send({ method: "textDocument/didOpen", params: { textDocument } });
  }

  /** Edits an open file without saving it. */
  change(file: string, text: string): void {
    this.#texts.set(file, text);
    const textDocument = { uri: this.#uri(file), version: ++this.#version };
    this.#send({
      method: "textDocument/didChange",
      params: { contentChanges: [{ text }], textDocument },
    });
  }

  async diagnostics(file: string): Promise<string[]> {
    const textDocument = { uri: this.#uri(file) };
    const { items } = await this.#request("textDocument/diagnostic", { textDocument });
    return items.map(({ message }: { message: string }) => message);
  }

  /** Where the definition of the first `text` in `file` leads, as `file: text`. */
  async definition(file: string, text: string): Promise<string[]> {
    const result = await this.#request("textDocument/definition", this.#at(file, text));
    return (
      [result ?? []].flat() as (Location & { targetUri?: string; targetSelectionRange?: Range })[]
    )
      .map(({ uri, range, targetUri, targetSelectionRange }) =>
        this.#describe({ range: targetSelectionRange ?? range, uri: targetUri ?? uri }),
      )
      .toSorted();
  }

  async references(file: string, text: string): Promise<string[]> {
    const context = { includeDeclaration: true };
    const result = await this.#request("textDocument/references", {
      ...this.#at(file, text),
      context,
    });
    return ((result ?? []) as Location[]).map((location) => this.#describe(location)).toSorted();
  }

  /** The new text of each file that a rename changes. */
  async rename(file: string, text: string, newName: string): Promise<Record<string, string>> {
    const result = await this.#request("textDocument/rename", { ...this.#at(file, text), newName });
    const changes: Record<string, { range: Range; newText: string }[]> = { ...result?.changes };
    for (const { textDocument, edits } of result?.documentChanges ?? []) {
      changes[textDocument.uri] = edits;
    }
    return Object.fromEntries(
      Object.entries(changes).map(([uri, edits]) => {
        const path = relative(this.#dir, fileURLToPath(uri));
        let content = this.#text(path);
        const sorted = edits
          .map(({ range, newText }) => ({ ...this.#offsets(content, range), newText }))
          .toSorted((a, b) => b.start - a.start);
        for (const { start, end, newText } of sorted) {
          content = content.slice(0, start) + newText + content.slice(end);
        }
        return [path, content];
      }),
    );
  }

  async hover(file: string, text: string): Promise<string> {
    const result = await this.#request("textDocument/hover", this.#at(file, text));
    return result?.contents?.value ?? "";
  }

  #describe({ uri, range }: Location): string {
    const path = relative(this.#dir, fileURLToPath(uri));
    const text = this.#text(path);
    const { start, end } = this.#offsets(text, range);
    return `${path}:${range.start.line + 1}: ${text.slice(start, end)}`;
  }

  #text(file: string): string {
    return this.#texts.get(file) ?? readFileSync(join(this.#dir, file), "utf8");
  }

  #offsets(text: string, { start, end }: Range): { start: number; end: number } {
    const lines = text.split("\n");
    const offset = ({ line, character }: Position) =>
      lines.slice(0, line).reduce((sum, { length }) => sum + length + 1, 0) + character;
    return { end: offset(end), start: offset(start) };
  }

  #uri(file: string): string {
    return pathToFileURL(join(this.#dir, file)).href;
  }

  /** The position of `text`, or of the part of it after a `|`. */
  #at(file: string, text: string): object {
    const caret = Math.max(text.indexOf("|"), 0);
    const index = this.#text(file).indexOf(text.replace("|", ""));
    if (index < 0) throw new Error(`'${text}' is not in ${file}`);
    const before = this.#text(file)
      .slice(0, index + caret)
      .split("\n");
    const position = { character: before.at(-1)!.length, line: before.length - 1 };
    return { position, textDocument: { uri: this.#uri(file) } };
  }

  #send(message: object): void {
    const text = JSON.stringify({ jsonrpc: "2.0", ...message });
    this.#child.stdin.write(`Content-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  }

  #request(method: string, params: object): Promise<any> {
    const id = ++this.#id;
    this.#send({ id, method, params });
    return new Promise((done, fail) => {
      this.#pending.set(id, ({ result, error }) =>
        error ? fail(new Error(error.message)) : done(result),
      );
    });
  }

  #receive(data: Buffer): void {
    this.#buffer = Buffer.concat([this.#buffer, data]);
    for (;;) {
      const header = this.#buffer.indexOf("\r\n\r\n");
      if (header < 0) return;
      const length = Number(
        /Content-Length: (\d+)/i.exec(this.#buffer.toString("latin1", 0, header))![1],
      );
      const start = header + 4;
      if (this.#buffer.length < start + length) return;
      const message = JSON.parse(this.#buffer.toString("utf8", start, start + length));
      this.#buffer = this.#buffer.subarray(start + length);
      if (message.method === undefined) this.#pending.get(message.id)?.(message);
      else if (message.id !== undefined) {
        const items =
          message.method === "workspace/configuration" ? message.params.items : undefined;
        this.#send({ id: message.id, result: items?.map(() => null) ?? null });
      }
    }
  }
}

/** Creates a project and opens all of its files in an editor. */
export const openProject = async (files: Record<string, string>): Promise<LanguageServer> => {
  const server = await LanguageServer.start(createFixture(files).dir);
  for (const file of Object.keys(files)) server.open(file);
  return server;
};
