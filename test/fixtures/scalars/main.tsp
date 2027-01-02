scalar Id extends string;
scalar UserId extends Id;
scalar Opaque;
@encode("unixTimestamp", int32) scalar Epoch extends utcDateTime;
model All {
  id: UserId; opaque: Opaque; epoch: Epoch;
  i64: int64; price: decimal; f: float32; b: boolean; url: url; bytes: bytes;
  date: plainDate; time: plainTime; utc: utcDateTime; offset: offsetDateTime; dur: duration;
  unix: unixTimestamp32;
  @encode(string) big: int64;
  @encode("unixTimestamp", int32) at: utcDateTime | null;
  @encode("seconds", float32) took?: duration;
  @encode(ArrayEncoding.commaDelimited) list: string[];
  @encodedName("application/json", "json_name") renamed: string;
}
