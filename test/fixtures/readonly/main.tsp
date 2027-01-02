import "@typespec/http";
import "../../../lib/main.tsp";
using Http;
model Pet { name: string; tags?: string[]; matrix: int32[][]; pair: [string, int32[]]; }
model Dog extends Pet { owner: { ids: (string | int32)[] } | null; }
model Names is string[];
model Open is Record<string[]>;
@discriminated union Event { pet: Pet, dog: Dog }
model Custom { @TypeScript.tsType("Date[]") dates: string[]; }
alias Pets = Pet[];
@route("/a") @post op create(@query limit?: int32 = 1, @body pets: Pet[]): Pet[] | null;
