/** Kind of user. */
enum Kind { Member: "member", Admin: "admin", other }
enum Level { Low: 1, High: 2 }
enum Wire { @encodedName("application/json", "ready") READY }
union Shape { circle: "circle", "square", string }
union Account { Admin, Member }
model Admin { kind: Kind.Admin; level: Level; }
model Member { kind: Kind.Member; shape: Shape; }
@discriminated union Event { admin: Admin, member: Member }
@discriminated(#{ envelope: "none" }) union Flat { x: X, y: Y }
model X { kind: "x" } model Y { kind: "y" }
