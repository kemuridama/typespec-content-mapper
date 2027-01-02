export interface Pet {
  name: string;
}
/** Pets, page by page. */
export type PetPage = { items: Pet[] };
export type Same = Pet;
export type Mixed = string | Pet[];
export type Shape = { pet: Pet };
export type Loop = Anonymous;
export type Pets = Pet[];
export type Far = Pet$1;
export type my_name = string;
export interface read {
  input: {};
  parsedInput: read["input"];
  output: Pet;
}
export type ReadInput = read["input"];
export type ReadParsedInput = read["parsedInput"];
export type ReadOutput = read["output"];
export interface Reads {
  read: {
    input: {};
    parsedInput: Reads["read"]["input"];
    output: Pet;
  };
}
export type ReadsReadInput = Reads["read"]["input"];
export type ReadsReadParsedInput = Reads["read"]["parsedInput"];
export type ReadsReadOutput = Reads["read"]["output"];
export namespace Inner {
  export type Pet = Pet$2;
}
/** All operations of the program. */
export interface Operations {
  read: read;
  Reads: Reads;
}
type Anonymous = { children: Anonymous[] };
type Pet$2 = Pet;
import type { Pet as Pet$1 } from "./other.tsp";
