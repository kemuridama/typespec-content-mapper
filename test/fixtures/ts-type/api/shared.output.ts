export type Kind = Kind$1;
export interface Base {
  value: default_;
}
type Subset<A extends B, B> = A;
type Check = Subset<"a", `${Kind$1}`>;
type Check$1 = Subset<"b", `${Kind$1}`>;
type Check$2 = Subset<`${Kind$1}`, "a" | "b">;
import type { Kind as Kind$1 } from "../lib/kind.ts";
import type { default as default_ } from "pkg";
