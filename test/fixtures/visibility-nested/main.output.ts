export interface Pet {
  id: string;
  password?: string;
  name: string;
}
export type PetRead = Omit<Pet, "password">;
/** Someone */
export interface Owner {
  pets?: Pet[];
  friend: Owner | null;
  name: string;
}
/** Someone */
export type OwnerRead = Omit<Owner, "pets" | "friend"> & { [K in keyof Pick<Owner, "pets">]: PetRead[] } & { [K in keyof Pick<Owner, "friend">]: OwnerRead | null };
export interface Company extends Owner {
  tax_id: string;
}
export type CompanyRead = Omit<Company, "pets" | "friend" | "tax_id"> & { [K in keyof Pick<Company, "pets">]: PetRead[] } & { [K in keyof Pick<Company, "friend">]: OwnerRead | null };
export type Pets = Pet[];
export type PetsRead = PetRead[];
export interface ByName {
  first: Pet;
  [key: string]: Pet;
}
export type ByNameRead = { first: PetRead; [key: string]: PetRead };
export type Any = Owner | Company | string;
export type AnyRead = OwnerRead | CompanyRead | string;
export interface Same {
  name: string;
}
export interface read {
  pathname: "/";
  input: {};
  output: { status: 200; body: { owner: AnyRead; all: PetsRead; map: ByNameRead; page: Page; same: Same } };
}
type Page = { items: PetRead[]; next?: Page };
