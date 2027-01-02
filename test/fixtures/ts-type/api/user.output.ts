export type Kind = Kind$1["x"] | Kind$1;
export interface User extends Base {
  kind: Kind;
  lib: Lib.Kind[];
  handler?: ((a: Date) => void);
}
import type { Kind as Kind$1 } from "../lib/kind.ts";
import type { Base } from "./shared.tsp";
import type { Lib } from "#lib";
