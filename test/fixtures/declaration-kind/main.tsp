/** A pet. */
model Pet { name: string; parent?: Pet; }
model Dog extends Pet { barks: boolean; }
model Puppy extends Dog { name: "Rex"; }
model Empty {}
enum Kind { A: "a" }
namespace Admin { model Pet { outer: Dog; } }
op read(id: string, limit?: int32 = 1): Pet;
interface Pets { remove(id: string): void; }
