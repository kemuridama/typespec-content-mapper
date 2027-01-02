export namespace Admin {
  export interface User {
    id: string;
  }
  /** All about users. */
  export interface Users {
    list: {
      input: {
        limit?: number;
      };
      parsedInput: Users["list"]["input"] & {
        limit: number;
      };
      output: undefined;
    };
    get: {
      input: {
        value: User;
      };
      parsedInput: Users["get"]["input"];
      output: undefined;
    };
    /** Removes a user. */
    delete: {
      input: {
        id: string;
      };
      parsedInput: Users["delete"]["input"];
      output: undefined;
    };
    "with-dash": {
      input: {
        [key: string]: number;
      };
      parsedInput: Users["with-dash"]["input"];
      output: undefined;
    };
  }
  export type UsersListInput = Users["list"]["input"];
  export type UsersListParsedInput = Users["list"]["parsedInput"];
  export type UsersListOutput = Users["list"]["output"];
  export type UsersGetInput = Users["get"]["input"];
  export type UsersGetParsedInput = Users["get"]["parsedInput"];
  export type UsersGetOutput = Users["get"]["output"];
  export type UsersDeleteInput = Users["delete"]["input"];
  export type UsersDeleteParsedInput = Users["delete"]["parsedInput"];
  export type UsersDeleteOutput = Users["delete"]["output"];
  export type UsersWithDashInput = Users["with-dash"]["input"];
  export type UsersWithDashParsedInput = Users["with-dash"]["parsedInput"];
  export type UsersWithDashOutput = Users["with-dash"]["output"];
  export interface ping {
    input: {
      value: User;
    };
    parsedInput: ping["input"];
    output: undefined;
  }
  export type PingInput = ping["input"];
  export type PingParsedInput = ping["parsedInput"];
  export type PingOutput = ping["output"];
}
/** All operations of the program. */
export interface Operations {
  "Admin.Users": Admin.Users;
  "Admin.ping": Admin.ping;
  Base: Base;
}
import type { Base } from "./base.tsp";
