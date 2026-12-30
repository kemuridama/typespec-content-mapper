import type { User, UserPage } from "./api/user.tsp";
import { Kind } from "./lib/kind.ts";

export function admins(page: UserPage): User[] {
  return page.items.filter((user) => user.kind === Kind.ADMIN);
}

export const user: User = {
  id: "1",
  name: "Alice",
  kind: Kind.MEMBER,
  createdAt: "2026-01-01T00:00:00Z",
};
