import "./other.tsp";
model Pet { name: string; }
model Page<T> { items: T[]; }
/** Pets, page by page. */
alias PetPage = Page<Pet>;
alias Same = Pet;
alias Mixed = string | Pet[];
alias Shape = { pet: Same };
alias Loop = { children: Loop[] };
alias List<T> = T[];
alias Pets = List<Pet>;
alias Far = Other.Pet;
alias `my-name` = Pet.name;
op read(): Pet;
interface Reads { read(): Pet; }
alias ReadAlias = read;
alias ReadsAlias = Reads;
alias OtherAlias = Other;
namespace Inner { alias Pet = global.Pet; }
namespace Nothing { alias ReadAlias = read; }
