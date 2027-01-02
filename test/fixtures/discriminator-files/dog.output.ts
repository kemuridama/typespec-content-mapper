export namespace Dogs {
  export interface Dog extends Pets.PetBase {
    kind: "dog";
  }
  export namespace Inner {
    export interface Pet {
      all: Pets.Pet;
    }
  }
}
import type { Pets } from "./pet.tsp";
