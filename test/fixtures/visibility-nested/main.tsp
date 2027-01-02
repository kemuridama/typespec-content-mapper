import "@typespec/http";
using Http;
model Pet {
  @visibility(Lifecycle.Read) id: string;
  @visibility(Lifecycle.Create) password?: string;
  name: string;
}
/** Someone */
model Owner { pets?: Pet[]; friend: Owner | null; name: string; }
model Company extends Owner { @encodedName("application/json", "tax_id") @visibility(Lifecycle.Create) taxId: string; }
model Pets is Pet[];
model ByName { ...Record<Pet>; first: Pet; }
union Any { Owner, Company, string }
model Page<T> { items: T[]; next?: Page<T>; }
model Same { name: string; }
op read(): { owner: Any; all: Pets; map: ByName; page: Page<Pet>; same: Same };
