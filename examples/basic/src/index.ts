import type { User, UserPage } from "./api/user.tsp";
import { Kind } from "./lib/kind.ts";

export const admins = (page: UserPage): User[] =>
  page.items.filter((user) => user.kind === Kind.ADMIN);

export const user: User = {
  createdAt: "2026-01-01T00:00:00Z",
  id: "1",
  kind: Kind.MEMBER,
  name: "Alice",
};
