export interface Pet {
  x: Admin.Pet;
  y: Admin.Audit.Log;
}
export namespace Admin {
  export interface Pet {
    outer: Pet$1;
    self: Pet;
  }
  export namespace Audit {
    export interface Log {
      pet: Pet;
      outer: Pet$1;
    }
  }
}
export namespace A {
  export namespace B {
    export interface C {
    }
  }
}
export namespace OnlyOps {
  export interface ping {
    input: {};
    parsedInput: ping["input"];
    output: undefined;
  }
  export type PingInput = ping["input"];
  export type PingParsedInput = ping["parsedInput"];
  export type PingOutput = ping["output"];
}
/** All operations of the program. */
export interface Operations {
  "OnlyOps.ping": OnlyOps.ping;
}
type Pet$1 = Pet;
