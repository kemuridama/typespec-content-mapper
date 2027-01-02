import "@typespec/http";
using Http;
model Address { city: string; }
model Png extends File { contentType: "image/png"; }
model Upload {
  image: HttpPart<File>;
  png?: HttpPart<Png>;
  more: HttpPart<File>[];
  caption: HttpPart<string>;
  address: HttpPart<Address>;
  named: HttpPart<int32, #{ name: "count" }>;
}
