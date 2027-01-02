namespace Shop;
/** A pet. */
model Pet {
  /**
   * Shown in lists.
   * Not unique.
   */
  name: string;
  nickname?: string;
  `content-type`: "a" | "b";
  tags: string[];
  matrix: int32[][];
  mixed: (string | int32)[];
  parent: Pet | null;
  scores: Record<float32>;
  owner: { id: string; age?: int32 };
  pair: [string, int32];
  anything: unknown;
  fixed: true;
  ratio: 1.5;
  gone: never;
}
model Empty {}
model Dog extends Pet { barks: boolean; }
model Copy is Pet { extra: string; }
model Names is string[];
op read(): Pet;
