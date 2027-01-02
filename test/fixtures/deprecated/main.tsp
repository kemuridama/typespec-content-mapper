/** A pet */
#deprecated "Use Animal */ instead"
model Pet {
  #deprecated "Use name"
  nick?: string;
  /**
   * First line
   * Second line
   */
  #deprecated "Use nick"
  name: string;
}
#suppress "deprecated" "For the test"
model Copy { ...Pet; }
#deprecated "Use Color"
enum Colour { red }
#deprecated "Use Id"
scalar Key extends string;
#deprecated "Use B"
union A { "a" }
#deprecated "Use Id"
alias Name = string;
alias Fine = string;
#deprecated "Use find"
op search(query?: string = ""): void;
interface Pets {
  #deprecated "Use read"
  get(): void;
  read(): void;
}
#deprecated "Use Pets"
interface Old { get(): void; }
