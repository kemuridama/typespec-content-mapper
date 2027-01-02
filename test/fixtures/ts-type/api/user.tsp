using TypeScript;
namespace Users;
@tsType("Kind[\"x\"] | Kind", "../lib/kind.ts") model Kind {}
model User extends Base {
  kind: Kind;
  @tsType("Lib.Kind[]", "#lib") lib: string;
  @tsType("(a: Date) => void") handler?: string;
}
