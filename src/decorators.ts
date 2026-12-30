import {
  createTypeSpecLibrary,
  getDirectoryPath,
  getSourceLocation,
  normalizePath,
  paramMessage,
  resolvePath,
  type DecoratorContext,
  type DiagnosticTarget,
  type Program,
  type Type,
} from "@typespec/compiler";
import { importedName } from "./expression.ts";

export const $lib = createTypeSpecLibrary({
  name: "@kemuridama/typespec-content-mapper",
  diagnostics: {
    "invalid-ts-type": {
      severity: "error",
      messages: {
        empty: "The TypeScript type must not be empty.",
        noName: paramMessage`The TypeScript type '${"type"}' has no name to import from '${"from"}'.`,
      },
    },
  },
});

/** The TypeScript type that `@tsType` sets for a TypeSpec type. */
export interface TsType {
  type: string;
  /** Module to import from. Relative paths are resolved to absolute ones. */
  from?: string;
  /** Where the arguments are written. */
  typeTarget: DiagnosticTarget;
  fromTarget?: DiagnosticTarget;
}

// The compiler and the mapper can load this module from different paths, so the key is global.
const key = Symbol.for("@kemuridama/typespec-content-mapper/tsType");

export function getTsType(program: Program, type: Type): TsType | undefined {
  return program.stateMap(key).get(type) as TsType | undefined;
}

function $tsType(context: DecoratorContext, target: Type, type: string, from?: string): void {
  const typeTarget = context.getArgumentTarget(0) ?? context.decoratorTarget;
  if (!/\S/.test(type)) {
    $lib.reportDiagnostic(context.program, {
      code: "invalid-ts-type",
      messageId: "empty",
      target: typeTarget,
    });
    return;
  }
  if (from !== undefined && !importedName(type)) {
    $lib.reportDiagnostic(context.program, {
      code: "invalid-ts-type",
      messageId: "noName",
      format: { type, from },
      target: typeTarget,
    });
    return;
  }
  const value: TsType = { type: type.trim(), typeTarget };
  if (from !== undefined) {
    value.from = /^\.\.?(\/|$)/.test(from) ? resolvePath(directoryOf(context), from) : from;
    value.fromTarget = context.getArgumentTarget(1) ?? context.decoratorTarget;
  }
  context.program.stateMap(key).set(target, value);
}

/** The directory of the file where the decorator is written. */
function directoryOf(context: DecoratorContext): string {
  const location = getSourceLocation(context.decoratorTarget);
  return getDirectoryPath(normalizePath(location!.file.path));
}

export const $decorators = { TypeScript: { tsType: $tsType } };
