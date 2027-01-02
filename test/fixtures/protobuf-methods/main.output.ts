export namespace Chat {
  export interface Request {
    userId: string;
  }
  export interface Response {
    ok: boolean;
  }
  export interface Messages {
    get: {
      kind: "unary";
      input: {
        userId: string;
      };
      parsedInput: Messages["get"]["input"];
      output: Response;
    };
    watch: {
      kind: "server_streaming";
      input: {
        userId: string;
      };
      parsedInput: Messages["watch"]["input"];
      output: Response;
    };
    upload: {
      kind: "client_streaming";
      input: {
        partName: string;
      };
      parsedInput: Messages["upload"]["input"];
      output: {};
    };
    talk: {
      kind: "bidi_streaming";
      input: {
        userId: string;
      };
      parsedInput: Messages["talk"]["input"];
      output: {};
    };
  }
  export type MessagesGetKind = Messages["get"]["kind"];
  export type MessagesGetInput = Messages["get"]["input"];
  export type MessagesGetParsedInput = Messages["get"]["parsedInput"];
  export type MessagesGetOutput = Messages["get"]["output"];
  export type MessagesWatchKind = Messages["watch"]["kind"];
  export type MessagesWatchInput = Messages["watch"]["input"];
  export type MessagesWatchParsedInput = Messages["watch"]["parsedInput"];
  export type MessagesWatchOutput = Messages["watch"]["output"];
  export type MessagesUploadKind = Messages["upload"]["kind"];
  export type MessagesUploadInput = Messages["upload"]["input"];
  export type MessagesUploadParsedInput = Messages["upload"]["parsedInput"];
  export type MessagesUploadOutput = Messages["upload"]["output"];
  export type MessagesTalkKind = Messages["talk"]["kind"];
  export type MessagesTalkInput = Messages["talk"]["input"];
  export type MessagesTalkParsedInput = Messages["talk"]["parsedInput"];
  export type MessagesTalkOutput = Messages["talk"]["output"];
}
