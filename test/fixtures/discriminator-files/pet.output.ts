export namespace Pets {
  export interface PetBase {
    kind: string;
  }
  export type Pet = Cats.Cat | Dogs.Dog;
  export namespace Cats {
    export interface PetBase {
    }
    export interface Pet {
    }
    export interface Cat extends Pets.PetBase {
      kind: "cat";
      friend: Pets.Pet;
    }
  }
}
import type { Dogs } from "./dog.tsp";
