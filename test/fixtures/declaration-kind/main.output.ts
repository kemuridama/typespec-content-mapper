/** A pet. */
export type Pet = {
  name: string;
  parent?: Pet;
};
export type Dog = Pet & {
  barks: boolean;
};
export type Puppy = Dog & {
  name: "Rex";
};
export type Empty = {
};
export type Kind = "a";
export namespace Admin {
  export type Pet = {
    outer: Dog;
  };
}
export type read = {
  input: {
    id: string;
    limit?: number;
  };
  parsedInput: read["input"] & {
    limit: number;
  };
  output: Pet;
};
export type ReadInput = read["input"];
export type ReadParsedInput = read["parsedInput"];
export type ReadOutput = read["output"];
export type Pets = {
  remove: {
    input: {
      id: string;
    };
    parsedInput: Pets["remove"]["input"];
    output: undefined;
  };
};
export type PetsRemoveInput = Pets["remove"]["input"];
export type PetsRemoveParsedInput = Pets["remove"]["parsedInput"];
export type PetsRemoveOutput = Pets["remove"]["output"];
/** All operations of the program. */
export type Operations = {
  read: read;
  Pets: Pets;
};
type Inherited<T, K> = { [P in keyof T & K]: T[P] };
type Subset<A extends B, B> = A;
type Check = Subset<{ name: "Rex" }, Inherited<Dog, "name">>;
