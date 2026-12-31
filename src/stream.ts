import { type ModelProperty, navigateType, type Program, type Type } from "@typespec/compiler";
import type { HttpPayloadBody } from "@typespec/http";
import { getTsType } from "./decorators.ts";

const EVENT_STREAM = "text/event-stream";

/** One kind of server-sent event. */
export interface StreamEvent {
  name: string;
  /** What `data` has, which is a property when `@data` marks one. */
  data: ModelProperty | Type;
}

/** What a stream consists of: server-sent events, or values that are all of the same type. */
export type Stream = { events: StreamEvent[] } | { item: Type };

const load = async <Module>(module: Promise<Module>): Promise<Module | undefined> =>
  module.catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ERR_MODULE_NOT_FOUND") return undefined;
    throw error;
  });

// Both are only there when the project uses them.
const streams = await load(import("@typespec/streams"));
const events = await load(import("@typespec/events"));

/** What `body` streams, or `undefined` when it is not a stream. */
export const streamOf = (program: Program, body: HttpPayloadBody): Stream | undefined => {
  const item = streamedType(program, body.property);
  if (!item) return undefined;
  const hasEvents =
    item.kind === "Union" &&
    body.contentTypes.includes(EVENT_STREAM) &&
    !getTsType(program, item) &&
    events?.isEvents(program, item);
  if (!hasEvents) return { item };
  return {
    events: [...item.variants.values()].map(({ name, type }) => ({
      data: eventData(program, type) ?? type,
      // This is the name that clients see when the server does not send one.
      name: typeof name === "string" ? name : "message",
    })),
  };
};

/** The argument of `@streamOf` on the model that `body` is from, also when that model is spread. */
const streamedType = (program: Program, body: ModelProperty | undefined): Type | undefined => {
  for (let property = body; property; property = property.sourceProperty) {
    const type = property.model && streams?.getStreamOf(program, property.model);
    if (type) return type;
  }
  return undefined;
};

/** The property with `@data`. `@typespec/events` reports an error when there is more than one. */
const eventData = (program: Program, type: Type): ModelProperty | undefined => {
  let data: ModelProperty | undefined;
  navigateType(
    type,
    {
      modelProperty: (property) => {
        if (events?.isEventData(program, property)) data ??= property;
      },
    },
    {},
  );
  return data;
};
