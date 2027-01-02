export interface Pet {
  readonly name: string;
  readonly tags?: string[];
  readonly matrix: number[][];
  readonly pair: [string, number[]];
}
export interface Dog extends Pet {
  readonly owner: { readonly ids: (string | number)[] } | null;
}
export type Names = string[];
export interface Open {
  readonly [key: string]: string[];
}
export type Event = { readonly kind: "pet"; readonly value: Pet } | { readonly kind: "dog"; readonly value: Dog };
export interface Custom {
  readonly dates: Date[];
}
export type Pets = Pet[];
export interface create {
  method: "post";
  path: "/a";
  pathname: "/a";
  input: {
    readonly limit?: number;
    readonly pets: Pet[];
  };
  parsedInput: create["input"] & {
    readonly limit: number;
  };
  output: { readonly status: 200; readonly body: Pet[] | null };
  error: never;
}
export type CreateMethod = create["method"];
export type CreatePath = create["path"];
export type CreatePathname = create["pathname"];
export type CreateInput = create["input"];
export type CreateParsedInput = create["parsedInput"];
export type CreateOutput = create["output"];
export type CreateError = create["error"];
/** All operations of the program. */
export interface Operations {
  create: create;
}
