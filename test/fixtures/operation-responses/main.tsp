import "@typespec/http";
using Http;
model Pet { name: string; }
@error model NotFound { @statusCode _: 404; message: string; }
@error model Failure { code: int32; }
@route("/a") @post op create(): { @statusCode _: 201; @header etag: string; @body pet: Pet } | NotFound | Failure;
@route("/b") op either(): { @statusCode _: 200 | 202; @body pet: Pet } | NoContentResponse;
@route("/c") op wrapped(): Pet | { @statusCode _: 409; @body error: Failure };
@route("/d") op ranged(): { @minValue(500) @maxValue(599) @statusCode _: int32; note: string };
@route("/e") op list(): Pet[];
@route("/f") op download(): File;
@route("/g") op unmarked(): { @statusCode _: 400; reason: string };
@route("/h") interface Pets { remove(): void; }
