import { expect, test } from "vitest";
import { renderText } from "./render.ts";

/** Only the members of operations. */
const operations = async (text: string) =>
  (
    await renderText(`
      import "@typespec/graphql";
      using GraphQL;
      ${text}
    `)
  )
    .replace(/\/\*\* All operations[^]*$/, "")
    .split("\n")
    .filter((line) => !/^export type .*\["/.test(line))
    .join("\n");

test("operations have a kind and the type of the field", async () => {
  expect(
    await operations(`
      @schema namespace Shop {
        model User { id: GraphQL.ID; name: string; }
        op friends(limit?: int32 = 10): User[];
        @operationFields(friends) model Person { name: string; }
        @query op user(id: string): User | null;
        interface Users {
          @mutation rename(id: string, name: string): User;
          @subscription renamed(): User;
        }
        @mutation op copied is user;
      }
    `),
  ).toMatchInlineSnapshot(`
    "export namespace Shop {
      export interface User {
        id: string;
        name: string;
      }
      export interface friends {
        input: {
          limit?: number;
        };
        parsedInput: friends["input"] & {
          limit: number;
        };
        output: User[];
      }
      export type FriendsInput = friends["input"];
      export type FriendsParsedInput = friends["parsedInput"];
      export type FriendsOutput = friends["output"];
      export interface Person {
        name: string;
      }
      export interface user {
        kind: "query";
        input: {
          id: string;
        };
        parsedInput: user["input"];
        output: User | null;
      }
      export type UserKind = user["kind"];
      export type UserInput = user["input"];
      export type UserParsedInput = user["parsedInput"];
      export type UserOutput = user["output"];
      export interface Users {
        rename: {
          kind: "mutation";
          input: {
            id: string;
            name: string;
          };
          parsedInput: Users["rename"]["input"];
          output: User;
        };
        renamed: {
          kind: "subscription";
          input: {};
          parsedInput: Users["renamed"]["input"];
          output: User;
        };
      }
      export type UsersRenameKind = Users["rename"]["kind"];
      export type UsersRenameInput = Users["rename"]["input"];
      export type UsersRenameParsedInput = Users["rename"]["parsedInput"];
      export type UsersRenameOutput = Users["rename"]["output"];
      export type UsersRenamedKind = Users["renamed"]["kind"];
      export type UsersRenamedInput = Users["renamed"]["input"];
      export type UsersRenamedParsedInput = Users["renamed"]["parsedInput"];
      export type UsersRenamedOutput = Users["renamed"]["output"];
      export interface copied {
        kind: "mutation";
        input: {
          id: string;
        };
        parsedInput: copied["input"];
        output: User | null;
      }
      export type CopiedKind = copied["kind"];
      export type CopiedInput = copied["input"];
      export type CopiedParsedInput = copied["parsedInput"];
      export type CopiedOutput = copied["output"];
    }
    "
  `);
});

test("operations only have the properties that are visible", async () => {
  expect(
    await operations(`
      model User {
        @visibility(Lifecycle.Read) id: string;
        @visibility(Lifecycle.Create) password: string;
        @visibility(Lifecycle.Query) search?: string;
        name: string;
      }
      @query op find(user: User): User[];
      @mutation op create(user: User): User;
    `),
  ).toMatchInlineSnapshot(`
    "export interface User {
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
    "
  `);
});

test("GraphQL operations have no route in programs that also use HTTP", async () => {
  const text = await renderText(`
    import "@typespec/graphql";
    import "@typespec/http";
    @TypeSpec.GraphQL.query op user(id: string): string;
    @TypeSpec.Http.route("/ping") op ping(): string;
  `);
  expect(text.replace(/export type [^]*?;\n|\/\*\* All operations[^]*$/g, ""))
    .toMatchInlineSnapshot(`
    "export interface user {
      kind: "query";
      input: {
        id: string;
      };
      parsedInput: user["input"];
      output: string;
    }
    export interface ping {
      method: "get";
      path: "/ping";
      pathname: "/ping";
      input: {};
      parsedInput: ping["input"];
      output: { status: 200; body: string };
      error: never;
    }
    "
  `);
});
