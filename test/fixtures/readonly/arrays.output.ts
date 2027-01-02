export interface Pet {
  name: string;
  tags?: readonly string[];
  matrix: readonly (readonly number[])[];
  pair: readonly [string, readonly number[]];
}
export interface Dog extends Pet {
  owner: { ids: readonly (string | number)[] } | null;
}
export type Names = readonly string[];
export interface Open {
  [key: string]: readonly string[];
}
export type Event = { kind: "pet"; value: Pet } | { kind: "dog"; value: Dog };
export interface Custom {
  dates: Date[];
}
export type Pets = readonly Pet[];
export interface create {
  method: "post";
  path: "/a";
  pathname: "/a";
  input: {
    limit?: number;
    pets: readonly Pet[];
  };
  parsedInput: create["input"] & {
    limit: number;
  };
  output: { status: 200; body: readonly Pet[] | null };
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
