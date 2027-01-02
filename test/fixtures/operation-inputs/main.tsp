import "@typespec/http";
using Http;
scalar PetId extends string;
model Pet { name: string; }
/** Changes a pet. */
@route("/a") @put op updatePet(
  /** Which one. */
  @path id: PetId,
  @query dryRun?: boolean = false,
  @query(#{ name: "page-size" }) pageSize?: int32,
  @header ifMatch?: string,
  @header contentType: "application/json",
  ...Pet,
): void;
@route("/b/{id}") @post op whole(@path id: PetId, @body pet: Pet): void;
@route("/c") @put op uploadFile(@body file: File): void;
@route("/d") @get op delete(): void;
