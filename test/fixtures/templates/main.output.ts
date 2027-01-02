export interface Pet {
  name: string;
}
export interface PetPage {
  items: Pet[];
  next?: string;
}
export interface NamedPage {
  items: Pet[];
  next?: string;
  title: string;
}
export interface Uses {
  page: { items: Pet[]; next?: string };
  tree: Tree;
  nested: Nested;
  partial: { name?: string };
}
type Tree = { value: Pet; children: Tree[] };
type Nested = number | Nested[];
