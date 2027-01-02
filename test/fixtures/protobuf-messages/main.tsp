import "@typespec/protobuf";
import "typespec-content-mapper";
using Protobuf;
using TypeScript;
@package({ name: "chat" }) namespace Chat;
enum Role { ROLE_UNSPECIFIED: 0, ADMIN: 1 }
scalar RoomId extends fixed64;
alias Big = uint64;
/** One of them. */
union Content {
  /** Plain. */ @field(4) plain_text: string,
  @field(5) image: bytes,
}
model Widget is Extern<"widget.proto", "test.Widget">;
model Message {
  @field(1) id: int64;
  @field(2) sent_at: WellKnown.Timestamp;
  @field(3) role: Role;
  content?: Content;
  @field(6) wrapped: Content;
  @field(7) counts: Map<string, sint64>;
  @field(8) rooms: RoomId[];
  @field(9) small: int32;
  @field(10) any: WellKnown.Any;
  @field(11) reply?: Message;
  @field(12) widget: Widget;
}
