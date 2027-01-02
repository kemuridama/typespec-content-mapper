import "@typespec/protobuf";
import "typespec-content-mapper";
using Protobuf;
using TypeScript;
@package namespace Chat {
  model Request { @field(1) user_id: int64; }
  model Response { @field(1) ok: boolean; }
  @Protobuf.service interface Messages {
    get(...Request): Response;
    @stream(StreamMode.Out) watch(...Request): Response;
    @stream(StreamMode.In) upload(@field(1) part_name: string): void;
    @stream(StreamMode.Duplex) talk(...Request): WellKnown.Empty;
  }
}
