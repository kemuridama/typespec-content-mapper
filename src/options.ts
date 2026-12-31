/** How object types are declared. */
const DECLARATION_KINDS = ["interface", "type"] as const;
export type DeclarationKind = (typeof DECLARATION_KINDS)[number];

/** How the parameters in the path of an operation are written: `{id}` or `:id`. */
const PATH_STYLES = ["braces", "colon"] as const;
export type PathStyle = (typeof PATH_STYLES)[number];

export interface RenderOptions {
  /** Defaults to `interface`. */
  declarationKind?: DeclarationKind;
  /** Defaults to `braces`. */
  pathStyle?: PathStyle;
  /** Whether the properties of object types are `readonly`. */
  readonlyProperties?: boolean;
  /** Whether arrays and tuples are `readonly`. */
  readonlyArrays?: boolean;
}

/** Fills in the defaults, and leaves out everything that is not about rendering. */
export const renderOptionsOf = ({
  declarationKind = "interface",
  pathStyle = "braces",
  readonlyArrays = false,
  readonlyProperties = false,
}: RenderOptions = {}): Required<RenderOptions> => ({
  declarationKind,
  pathStyle,
  readonlyArrays,
  readonlyProperties,
});

/** An option with a value that it cannot have. The options come from a JSON file. */
export const invalidOption = (
  options: Required<RenderOptions>,
): { name: string; error: string } | undefined => {
  const choices = { declarationKind: DECLARATION_KINDS, pathStyle: PATH_STYLES } as const;
  for (const name of ["declarationKind", "pathStyle"] as const) {
    const values: readonly string[] = choices[name];
    if (!values.includes(options[name])) {
      const list = values.map((value) => `'${value}'`).join(" or ");
      return { error: `'${name}' must be ${list}.`, name };
    }
  }
  for (const name of ["readonlyProperties", "readonlyArrays"] as const) {
    if (typeof options[name] !== "boolean") {
      return { error: `'${name}' must be true or false.`, name };
    }
  }
  return undefined;
};
