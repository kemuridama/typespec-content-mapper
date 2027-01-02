export namespace Shop {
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
