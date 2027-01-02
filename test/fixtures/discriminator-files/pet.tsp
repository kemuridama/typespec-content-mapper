namespace Pets {
  @discriminator("kind") model Pet { kind: string; }
  namespace Cats {
    model PetBase {}
    model Pet {}
    model Cat extends Pets.Pet { kind: "cat"; friend: Pets.Pet; }
  }
}
