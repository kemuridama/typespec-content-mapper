import {
  createTypeSpecLibrary,
  type DecoratorContext,
  type DiagnosticTarget,
  getDirectoryPath,
  getSourceLocation,
  normalizePath,
  NoTarget,
  paramMessage,
  type Program,
  resolvePath,
  type Type,
} from "@typespec/compiler";
import { checkTsTypes, isCheckSkipped } from "./check.ts";
import { importedName } from "./expression.ts";

export const $lib = createTypeSpecLibrary({
  diagnostics: {
    "invalid-ts-type": {
      messages: {
        empty: "The TypeScript type must not be empty.",
        noName: paramMessage`The TypeScript type '${"type"}' has no name to import from '${"from"}'.`,
      },
      severity: "error",
    },
    "ts-type-check-failed": {
      messages: {
        default: paramMessage`Could not check the types of '@tsType' with TypeScript: ${"error"}`,
      },
      severity: "warning",
    },
    "unresolved-ts-type": {
      messages: { default: paramMessage`${"message"} (TS${"code"})` },
      severity: "error",
    },
  },
  name: "typespec-content-mapper",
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
const key = Symbol.for("typespec-content-mapper/tsType");

export const getTsType = (program: Program, type: Type): TsType | undefined =>
  program.stateMap(key).get(type) as TsType | undefined;

const $tsType = (context: DecoratorContext, target: Type, type: string, from?: string): void => {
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
      format: { from, type },
      messageId: "noName",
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
};

/** The directory of the file where the decorator is written. */
const directoryOf = (context: DecoratorContext): string => {
  const location = getSourceLocation(context.decoratorTarget);
  return getDirectoryPath(normalizePath(location.file.path));
};

/** Reports types that TypeScript cannot resolve, so that `tsp compile` and editors show them. */
export const $onValidate = async (program: Program): Promise<void> => {
  if (isCheckSkipped(program)) return;
  try {
    const tsTypes = program.stateMap(key).values() as Iterable<TsType>;
    for (const { code, message, target } of await checkTsTypes(program, tsTypes)) {
      $lib.reportDiagnostic(program, {
        code: "unresolved-ts-type",
        format: { code: String(code), message },
        target,
      });
    }
  } catch (error) {
    $lib.reportDiagnostic(program, {
      code: "ts-type-check-failed",
      format: { error: error instanceof Error ? error.message : String(error) },
      target: NoTarget,
    });
  }
};

export const $decorators = { TypeScript: { tsType: $tsType } };
