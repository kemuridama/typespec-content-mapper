/** Kind of user. */
export type Kind = "member" | "admin" | "other";
export type Level = 1 | 2;
export type Wire = "ready";
export type Shape = "circle" | "square" | string;
export type Account = Admin | Member;
export interface Admin {
  kind: "admin";
  level: Level;
}
export interface Member {
  kind: "member";
  shape: Shape;
}
export type Event = { kind: "admin"; value: Admin } | { kind: "member"; value: Member };
export type Flat = X | Y;
export interface X {
  kind: "x";
}
export interface Y {
  kind: "y";
}
