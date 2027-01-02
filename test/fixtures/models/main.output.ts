/** A pet. */
export interface Pet {
  /**
   * Shown in lists.
   * Not unique.
   */
  name: string;
  nickname?: string;
  "content-type": "a" | "b";
  tags: string[];
  matrix: number[][];
  mixed: (string | number)[];
  parent: Pet | null;
  scores: { [key: string]: number };
  owner: { id: string; age?: number };
  pair: [string, number];
  anything: unknown;
  fixed: true;
  ratio: 1.5;
}
export interface Empty {
}
export interface Dog extends Pet {
  barks: boolean;
}
/** A pet. */
export interface Copy {
  /**
   * Shown in lists.
   * Not unique.
   */
  name: string;
  nickname?: string;
  "content-type": "a" | "b";
  tags: string[];
  matrix: number[][];
  mixed: (string | number)[];
  parent: Pet | null;
  scores: { [key: string]: number };
  owner: { id: string; age?: number };
  pair: [string, number];
  anything: unknown;
  fixed: true;
  ratio: 1.5;
  extra: string;
}
export type Names = string[];
export interface read {
  input: {};
  parsedInput: read["input"];
  output: Pet;
}
export type ReadInput = read["input"];
export type ReadParsedInput = read["parsedInput"];
export type ReadOutput = read["output"];
/** All operations of the program. */
export interface Operations {
  read: read;
}
