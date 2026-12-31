import { expect, test } from "vitest";
import { renderFiles } from "./render.ts";

const imports = `
  import "@typespec/events";
  import "@typespec/http";
  import "@typespec/http/streams";
  import "@typespec/sse";
  import "typespec-content-mapper";
  using Events;
  using Http;
  using Http.Streams;
  using SSE;
  using TypeScript;
  model Message { @visibility(Lifecycle.Create) token: string; text: string; }
  model Joined { name: string; at: utcDateTime; }
`;

const outputs = async (text: string, options?: Parameters<typeof renderFiles>[2]) =>
  (await renderFiles({ "main.tsp": `${imports}${text}` }, "main.tsp", options))
    .split("\n")
    .filter((line) => /^ +(output|error): /.test(line))
    .map((line) => line.trim());

test("server-sent events have a name and data", async () => {
  expect(
    await outputs(`
      @events union ChannelEvents {
        joined: Joined,
        said: { sender: string, @data @encode("unixTimestamp", int32) at: utcDateTime },
        Message,
        @contentType("text/plain") @terminalEvent "[done]",
      }
      @error model Failed { message: string; }
      @route("/a") op subscribe(): SSEStream<ChannelEvents> | Failed;
    `),
  ).toMatchInlineSnapshot(`
    [
      "output: { status: 200; body: string; stream: { event: "joined"; data: Joined } | { event: "said"; data: number } | { event: "message"; data: MessageRead } | { event: "message"; data: "[done]" } };",
      "error: { status: number; body: Failed };",
    ]
  `);
});

test("other streams have the type of their values", async () => {
  expect(
    await outputs(`
      @route("/a") op lines(): JsonlStream<Message>;
      @route("/b") op more(): { @header("X-Id") id: string; ...JsonlStream<Joined> } | null;
      @route("/c") op plain(): { @header contentType: "text/event-stream"; @body body: string };
    `),
  ).toMatchInlineSnapshot(`
    [
      "output: { status: 200; body: string; stream: MessageRead };",
      "error: never;",
      "output: { status: 200; body: string; headers: { "x-id": string }; stream: Joined } | { status: 200; body: null };",
      "error: never;",
      "output: { status: 200; body: string };",
      "error: never;",
    ]
  `);
});

test("@tsType replaces all events", async () => {
  expect(
    await outputs(`
      @tsType("MyEvent", "./event.ts") @events union MyEvents { Joined }
      @route("/a") op subscribe(): SSEStream<MyEvents>;
    `),
  ).toMatchInlineSnapshot(`
    [
      "output: { status: 200; body: string; stream: MyEvents };",
      "error: never;",
    ]
  `);
});

test("streams can be read-only", async () => {
  expect(
    await outputs(`@events union E { joined: Joined } @route("/a") op subscribe(): SSEStream<E>;`, {
      readonlyProperties: true,
    }),
  ).toMatchInlineSnapshot(`
    [
      "output: { readonly status: 200; readonly body: string; readonly stream: { readonly event: "joined"; readonly data: Joined } };",
      "error: never;",
    ]
  `);
});
