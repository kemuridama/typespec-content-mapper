using TypeScript;

namespace Example;

@tsType("Kind", "../lib/kind.ts")
enum Kind {
  MEMBER: "member",
  ADMIN: "admin",
}

/** Someone who can sign in. */
model User {
  id: string;
  name: string;
  kind: Kind;
  ...Timestamps;
}

model UserPage is Page<User>;
