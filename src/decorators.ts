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
import type { Node } from "./ast.ts";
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

/**
 * Adds the template instance that `type` belongs to, if any. It makes the compiler also show the
 * place that uses the template.
 */
const withInstance = (target: DiagnosticTarget, type: Type): DiagnosticTarget => {
  // The property of a model only knows its model once that is complete.
  const owner = type.kind === "ModelProperty" ? type.model : type;
  const templateMapper = owner && "templateMapper" in owner ? owner.templateMapper : undefined;
  return templateMapper && isNode(target) ? { node: target, templateMapper } : target;
};

const isNode = (target: DiagnosticTarget): target is Node =>
  "kind" in target && typeof target.kind === "number";

const $tsType = (context: DecoratorContext, target: Type, type: string, from?: string): void => {
  const typeTarget = context.getArgumentTarget(0) ?? context.decoratorTarget;
  if (!/\S/.test(type)) {
    $lib.reportDiagnostic(context.program, {
      code: "invalid-ts-type",
      messageId: "empty",
      target: withInstance(typeTarget, target),
    });
    return;
  }
  if (from !== undefined && !importedName(type)) {
    $lib.reportDiagnostic(context.program, {
      code: "invalid-ts-type",
      format: { from, type },
      messageId: "noName",
      target: withInstance(typeTarget, target),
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
    const tsTypes = program.stateMap(key) as Map<Type, TsType>;
    for (const { code, message, target, type } of await checkTsTypes(program, tsTypes)) {
      $lib.reportDiagnostic(program, {
        code: "unresolved-ts-type",
        format: { code: String(code), message },
        target: withInstance(target, type),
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
