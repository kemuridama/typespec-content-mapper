model Page<T> { items: T[]; next?: string; }
model Tree<T> { value: T; children: Tree<T>[]; }
union Nested<T> { T, Nested<T>[] }
model Pet { name: string; }
model PetPage is Page<Pet>;
model NamedPage extends Page<Pet> { title: string; }
model Uses { page: Page<Pet>; tree: Tree<Pet>; nested: Nested<int32>; partial: OptionalProperties<Pet>; }
