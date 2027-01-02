import "@typespec/http"; import "./base.tsp";
using Http;
model ListPetsInput { mine: true; }
model GetInput { outer: true; }
op listPets(limit?: int32 = 20): void;
@route("/b") interface `pet-groups` extends Base { `with-dash`(): void; }
@route("/c") namespace Admin {
  model User { input: GetInput; other: SaveInput; }
  @route("/d") op get(): void;
  @route("/e") @post op listPets(): void;
}
@route("/f") op save(): void;
