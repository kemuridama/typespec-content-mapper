export interface User {
  id: string;
  password: string;
  search?: string;
  name: string;
}
export type UserReadOrQuery = Omit<User, "password">;
export type UserRead = Omit<User, "password" | "search">;
export type UserCreateOrUpdate = Omit<User, "id" | "search">;
export interface find {
  kind: "query";
  input: {
    user: UserReadOrQuery;
  };
  parsedInput: find["input"];
  output: UserRead[];
}
export interface create {
  kind: "mutation";
  input: {
    user: UserCreateOrUpdate;
  };
  parsedInput: create["input"];
  output: UserRead;
}
