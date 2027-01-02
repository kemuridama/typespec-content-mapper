enum Kind { cat, dog: "Dog" }
/** Some animal */
@discriminator("kind") model Pet { kind: Kind; name: string; friend?: Pet; }
model Cat extends Pet { kind: Kind.cat; meow: int32; }
model Furry extends Pet { fur: string; }
model Dog extends Furry { kind: Kind.dog; bark: string; }
model Puppy extends Dog { age: int32; }
model Owner { pets: Pet[]; }
@discriminator("kind") model Alone { kind: string; }
