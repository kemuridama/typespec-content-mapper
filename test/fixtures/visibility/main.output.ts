export interface Pet {
  id: string;
  password?: string;
  name: string;
}
export type PetCreate = Omit<Pet, "id">;
export type PetRead = Omit<Pet, "password">;
export type PetUpdate = Omit<Pet, "id" | "password">;
export interface Pets {
  create: {
    pathname: "/pets";
    input: {
      pet: PetCreate;
    };
    output: { status: 201; body: PetRead };
  };
  list: {
    pathname: "/pets";
    input: {};
    output: { status: 200; body: PetRead[] };
  };
  read: {
    pathname: `/pets/${string}`;
    input: {
      id: string;
    };
    output: { status: 200; body: PetRead };
  };
  replace: {
    pathname: "/pets";
    input: {
      password?: string;
      name: string;
    };
    output: { status: 204; body: undefined };
  };
  upload: {
    pathname: "/pets/form";
    input: {
      body: { pet: PetCreate };
    };
    output: { status: 204; body: undefined };
  };
  update: {
    pathname: `/pets/${string}`;
    input: {
      id: string;
      pet: PetUpdate;
    };
    output: { status: 204; body: undefined };
  };
}
