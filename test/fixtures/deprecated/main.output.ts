/**
 * A pet
 * @deprecated Use Animal *\/ instead
 */
export interface Pet {
  /** @deprecated Use name */
  nick?: string;
  /**
   * First line
   * Second line
   * @deprecated Use nick
   */
  name: string;
}
export interface Copy {
  /** @deprecated Use name */
  nick?: string;
  /**
   * First line
   * Second line
   * @deprecated Use nick
   */
  name: string;
}
/** @deprecated Use Color */
export type Colour = "red";
/** @deprecated Use Id */
export type Key = string;
/** @deprecated Use B */
export type A = "a";
/** @deprecated Use Id */
export type Name = string;
export type Fine = string;
/** @deprecated Use find */
export interface search {
  input: {
    query?: string;
  };
  parsedInput: search["input"] & {
    query: string;
  };
  output: undefined;
}
/** @deprecated Use find */
export type SearchInput = search["input"];
/** @deprecated Use find */
export type SearchParsedInput = search["parsedInput"];
/** @deprecated Use find */
export type SearchOutput = search["output"];
export interface Pets {
  /** @deprecated Use read */
  get: {
    input: {};
    parsedInput: Pets["get"]["input"];
    output: undefined;
  };
  read: {
    input: {};
    parsedInput: Pets["read"]["input"];
    output: undefined;
  };
}
/** @deprecated Use read */
export type PetsGetInput = Pets["get"]["input"];
/** @deprecated Use read */
export type PetsGetParsedInput = Pets["get"]["parsedInput"];
/** @deprecated Use read */
export type PetsGetOutput = Pets["get"]["output"];
export type PetsReadInput = Pets["read"]["input"];
export type PetsReadParsedInput = Pets["read"]["parsedInput"];
export type PetsReadOutput = Pets["read"]["output"];
/** @deprecated Use Pets */
export interface Old {
  get: {
    input: {};
    parsedInput: Old["get"]["input"];
    output: undefined;
  };
}
/** @deprecated Use Pets */
export type OldGetInput = Old["get"]["input"];
/** @deprecated Use Pets */
export type OldGetParsedInput = Old["get"]["parsedInput"];
/** @deprecated Use Pets */
export type OldGetOutput = Old["get"]["output"];
/** All operations of the program. */
export interface Operations {
  search: search;
  Pets: Pets;
  Old: Old;
}
