import { type DiagnosticTarget, getSourceLocation, normalizePath } from "@typespec/compiler";
import {
  MappedCodeBuilder,
  type PositionEncoding,
  SpanMapFeature,
  type SpanMapFeatures,
} from "ts-content-mapper";
import type { IdentifierNode } from "../ast.ts";
import { MARK } from "./text.ts";

/**
 * References between TypeSpec types are not mapped, so TypeScript would only rename some of them
 * when asked from a `.tsp` file.
 */
export const TYPE_NAME_FEATURES = SpanMapFeature.All & ~SpanMapFeature.Rename;

/** A range of the `.tsp` text. */
export interface Span {
  pos: number;
  end: number;
}

/** The text of a generated module, with mappings to the `.tsp` file that it is from. */
export class Output {
  readonly builder: MappedCodeBuilder;
  readonly #file: string;
  readonly #source: string;
  /** Origins of the text between marks, by their number. */
  readonly #origins: Span[] = [];

  constructor(file: string, source: string, encoding: PositionEncoding) {
    this.#file = file;
    this.#source = source;
    this.builder = new MappedCodeBuilder(source, { positionEncoding: encoding });
  }

  /** Appends generated text that has no marks. */
  append(text: string): void {
    this.builder.append(text);
  }

  /** Appends generated text, turning the marks in it into mappings. */
  write(text: string): void {
    for (const part of text.split(MARK.start)) {
      const [origin, marked, rest] = part.split(new RegExp(`[${MARK.separator}${MARK.end}]`));
      if (marked === undefined || rest === undefined) {
        this.append(part);
        continue;
      }
      this.#writeSpan(marked, this.#origins[Number(origin)]!);
      this.append(rest);
    }
  }

  #writeSpan(text: string, { pos, end }: Span): void {
    if (this.#source.slice(pos, end) === text) {
      this.builder.appendVerbatim(pos, end);
    } else {
      this.builder.appendAtom(text, pos, end);
    }
  }

  /** Marks `text`, so that `write` maps it to `origin`. */
  mark(text: string, origin: Span | undefined): string {
    if (!origin) return text;
    let index = this.#origins.findIndex(({ pos, end }) => pos === origin.pos && end === origin.end);
    if (index < 0) index = this.#origins.push(origin) - 1;
    return `${MARK.start}${index}${MARK.separator}${text}${MARK.end}`;
  }

  writeName(
    id: IdentifierNode,
    name: string,
    features: SpanMapFeatures = SpanMapFeature.All,
  ): void {
    if (this.#source.slice(id.pos, id.end) === name) {
      this.builder.appendVerbatim(id.pos, id.end, features);
    } else {
      // The new name would replace text that means something else, such as a quoted name.
      this.builder.appendAlias(name, id.pos, id.end, features & ~SpanMapFeature.Rename);
    }
  }

  /** Writes a documentation comment, unless there is nothing to say. */
  writeDoc(text: string | undefined, deprecated: string | undefined, indent: string): void {
    const tag = deprecated === undefined ? "" : `\n@deprecated ${deprecated}`;
    const doc = `${text?.trim() ?? ""}${tag}`.trim().replaceAll("*/", "*\\/");
    if (!doc) return;
    const lines = doc.split(/\r?\n/);
    this.append(
      lines.length === 1
        ? `${indent}/** ${doc} */\n`
        : `${indent}/**\n${lines.map((line) => `${indent} * ${line}`.trimEnd()).join("\n")}\n${indent} */\n`,
    );
  }

  /** The span of `target` when it is in this file. */
  spanOf(target: DiagnosticTarget): Span | undefined {
    const location = getSourceLocation(target);
    if (!location || normalizePath(location.file.path) !== this.#file) return undefined;
    return { end: location.end, pos: location.pos };
  }

  /** Like `spanOf`, but narrowed to `text` when the string literal contains it as is. */
  stringOrigin(target: DiagnosticTarget, text: string): (Span & { exact: boolean }) | undefined {
    const span = this.spanOf(target);
    if (!span) return undefined;
    const offset = this.#source.slice(span.pos, span.end).indexOf(text);
    if (offset < 0) return { ...span, exact: false };
    const pos = span.pos + offset;
    return { end: pos + text.length, exact: true, pos };
  }
}
