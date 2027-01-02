export type Id = string;
export type UserId = string;
export type Opaque = unknown;
export type Epoch = number;
export interface All {
  id: UserId;
  opaque: Opaque;
  epoch: Epoch;
  i64: number;
  price: number;
  f: number;
  b: boolean;
  url: string;
  bytes: string;
  date: string;
  time: string;
  utc: string;
  offset: string;
  dur: string;
  unix: number;
  big: string;
  at: number | null;
  took?: number;
  list: string;
  json_name: string;
}
