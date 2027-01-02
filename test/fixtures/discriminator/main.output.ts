export type Kind = "cat" | "Dog";
/** Some animal */
export interface PetBase {
  kind: Kind;
  name: string;
  friend?: Pet;
}
/** Some animal */
export type Pet = Cat | Dog;
export interface Cat extends PetBase {
  kind: "cat";
  meow: number;
}
export interface Furry extends PetBase {
  fur: string;
}
export interface Dog extends Furry {
  kind: "Dog";
  bark: string;
}
export interface Puppy extends Dog {
  age: number;
}
export interface Owner {
  pets: Pet[];
}
export interface Alone {
  kind: string;
}
