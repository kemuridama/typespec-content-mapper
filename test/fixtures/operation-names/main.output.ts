export interface ListPetsInput {
  mine: true;
}
export interface GetInput {
  outer: true;
}
export interface listPets {
  method: "post";
  path: "/";
  pathname: "/";
  input: {
    limit?: number;
  };
  parsedInput: listPets["input"] & {
    limit: number;
  };
  output: { status: 204; body: undefined };
  error: never;
}
export type ListPetsMethod = listPets["method"];
export type ListPetsPath = listPets["path"];
export type ListPetsPathname = listPets["pathname"];
export type ListPetsParsedInput = listPets["parsedInput"];
export type ListPetsOutput = listPets["output"];
export type ListPetsError = listPets["error"];
export interface pet_groups {
  delete: {
    method: "get";
    path: "/b/x";
    pathname: "/b/x";
    input: {};
    parsedInput: pet_groups["delete"]["input"];
    output: { status: 204; body: undefined };
    error: never;
  };
  "with-dash": {
    method: "get";
    path: "/b";
    pathname: "/b";
    input: {};
    parsedInput: pet_groups["with-dash"]["input"];
    output: { status: 204; body: undefined };
    error: never;
  };
}
export type PetGroupsDeleteMethod = pet_groups["delete"]["method"];
export type PetGroupsDeletePath = pet_groups["delete"]["path"];
export type PetGroupsDeletePathname = pet_groups["delete"]["pathname"];
export type PetGroupsDeleteInput = pet_groups["delete"]["input"];
export type PetGroupsDeleteParsedInput = pet_groups["delete"]["parsedInput"];
export type PetGroupsDeleteOutput = pet_groups["delete"]["output"];
export type PetGroupsDeleteError = pet_groups["delete"]["error"];
export type PetGroupsWithDashMethod = pet_groups["with-dash"]["method"];
export type PetGroupsWithDashPath = pet_groups["with-dash"]["path"];
export type PetGroupsWithDashPathname = pet_groups["with-dash"]["pathname"];
export type PetGroupsWithDashInput = pet_groups["with-dash"]["input"];
export type PetGroupsWithDashParsedInput = pet_groups["with-dash"]["parsedInput"];
export type PetGroupsWithDashOutput = pet_groups["with-dash"]["output"];
export type PetGroupsWithDashError = pet_groups["with-dash"]["error"];
export namespace Admin {
  export interface User {
    input: GetInput$1;
    other: SaveInput$1;
  }
  export interface get {
    method: "get";
    path: "/c/d";
    pathname: "/c/d";
    input: {};
    parsedInput: get["input"];
    output: { status: 204; body: undefined };
    error: never;
  }
  export type GetMethod = get["method"];
  export type GetPath = get["path"];
  export type GetPathname = get["pathname"];
  export type GetInput = get["input"];
  export type GetParsedInput = get["parsedInput"];
  export type GetOutput = get["output"];
  export type GetError = get["error"];
  export interface listPets {
    method: "post";
    path: "/c/e";
    pathname: "/c/e";
    input: {};
    parsedInput: listPets["input"];
    output: { status: 204; body: undefined };
    error: never;
  }
  export type ListPetsMethod = listPets["method"];
  export type ListPetsPath = listPets["path"];
  export type ListPetsPathname = listPets["pathname"];
  export type ListPetsInput = listPets["input"];
  export type ListPetsParsedInput = listPets["parsedInput"];
  export type ListPetsOutput = listPets["output"];
  export type ListPetsError = listPets["error"];
}
export interface save {
  method: "get";
  path: "/f";
  pathname: "/f";
  input: {};
  parsedInput: save["input"];
  output: { status: 204; body: undefined };
  error: never;
}
export type SaveMethod = save["method"];
export type SavePath = save["path"];
export type SavePathname = save["pathname"];
export type SaveInput = save["input"];
export type SaveParsedInput = save["parsedInput"];
export type SaveOutput = save["output"];
export type SaveError = save["error"];
/** All operations of the program. */
export interface Operations {
  listPets: listPets;
  "pet-groups": pet_groups;
  "Admin.get": Admin.get;
  "Admin.listPets": Admin.listPets;
  save: save;
  Base: Base;
}
type GetInput$1 = GetInput;
import type { SaveInput as SaveInput$1, Base } from "./base.tsp";
