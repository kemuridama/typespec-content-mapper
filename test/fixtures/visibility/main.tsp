import "@typespec/http";
using Http;
model Pet {
  @visibility(Lifecycle.Read) id: string;
  @visibility(Lifecycle.Create) password?: string;
  name: string;
}
@route("/pets") interface Pets {
  @post create(@body pet: Pet): { @statusCode _: 201; @body pet: Pet };
  @get list(): Pet[];
  @get @route("/{id}") read(@path id: string): Pet;
  @put replace(...Pet): void;
  @post @route("/form") upload(@multipartBody body: { pet: HttpPart<Pet> }): void;
  @patch(#{ implicitOptionality: false }) @route("/{id}") update(@path id: string, @body pet: Pet): void;
}
