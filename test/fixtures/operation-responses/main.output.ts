export interface Pet {
  name: string;
}
export interface NotFound {
  _: 404;
  message: string;
}
export interface Failure {
  code: number;
}
export interface create {
  method: "post";
  path: "/a";
  pathname: "/a";
  input: {};
  parsedInput: create["input"];
  output: { status: 201; body: Pet; headers: { etag: string } };
  error: { status: 404; body: { message: string } } | { status: number; body: Failure };
}
export type CreateMethod = create["method"];
export type CreatePath = create["path"];
export type CreatePathname = create["pathname"];
export type CreateInput = create["input"];
export type CreateParsedInput = create["parsedInput"];
export type CreateOutput = create["output"];
export type CreateError = create["error"];
export interface either {
  method: "get";
  path: "/b";
  pathname: "/b";
  input: {};
  parsedInput: either["input"];
  output: { status: 200; body: Pet } | { status: 202; body: Pet } | { status: 204; body: undefined };
  error: never;
}
export type EitherMethod = either["method"];
export type EitherPath = either["path"];
export type EitherPathname = either["pathname"];
export type EitherInput = either["input"];
export type EitherParsedInput = either["parsedInput"];
export type EitherOutput = either["output"];
export type EitherError = either["error"];
export interface wrapped {
  method: "get";
  path: "/c";
  pathname: "/c";
  input: {};
  parsedInput: wrapped["input"];
  output: { status: 200; body: Pet };
  error: { status: 409; body: Failure };
}
export type WrappedMethod = wrapped["method"];
export type WrappedPath = wrapped["path"];
export type WrappedPathname = wrapped["pathname"];
export type WrappedInput = wrapped["input"];
export type WrappedParsedInput = wrapped["parsedInput"];
export type WrappedOutput = wrapped["output"];
export type WrappedError = wrapped["error"];
export interface ranged {
  method: "get";
  path: "/d";
  pathname: "/d";
  input: {};
  parsedInput: ranged["input"];
  output: { status: number; body: { note: string } };
  error: never;
}
export type RangedMethod = ranged["method"];
export type RangedPath = ranged["path"];
export type RangedPathname = ranged["pathname"];
export type RangedInput = ranged["input"];
export type RangedParsedInput = ranged["parsedInput"];
export type RangedOutput = ranged["output"];
export type RangedError = ranged["error"];
export interface list {
  method: "get";
  path: "/e";
  pathname: "/e";
  input: {};
  parsedInput: list["input"];
  output: { status: 200; body: Pet[] };
  error: never;
}
export type ListMethod = list["method"];
export type ListPath = list["path"];
export type ListPathname = list["pathname"];
export type ListInput = list["input"];
export type ListParsedInput = list["parsedInput"];
export type ListOutput = list["output"];
export type ListError = list["error"];
export interface download {
  method: "get";
  path: "/f";
  pathname: "/f";
  input: {};
  parsedInput: download["input"];
  output: { status: 200; body: Blob };
  error: never;
}
export type DownloadMethod = download["method"];
export type DownloadPath = download["path"];
export type DownloadPathname = download["pathname"];
export type DownloadInput = download["input"];
export type DownloadParsedInput = download["parsedInput"];
export type DownloadOutput = download["output"];
export type DownloadError = download["error"];
export interface unmarked {
  method: "get";
  path: "/g";
  pathname: "/g";
  input: {};
  parsedInput: unmarked["input"];
  output: { status: 400; body: { reason: string } };
  error: never;
}
export type UnmarkedMethod = unmarked["method"];
export type UnmarkedPath = unmarked["path"];
export type UnmarkedPathname = unmarked["pathname"];
export type UnmarkedInput = unmarked["input"];
export type UnmarkedParsedInput = unmarked["parsedInput"];
export type UnmarkedOutput = unmarked["output"];
export type UnmarkedError = unmarked["error"];
export interface Pets {
  remove: {
    method: "get";
    path: "/h";
    pathname: "/h";
    input: {};
    parsedInput: Pets["remove"]["input"];
    output: { status: 204; body: undefined };
    error: never;
  };
}
export type PetsRemoveMethod = Pets["remove"]["method"];
export type PetsRemovePath = Pets["remove"]["path"];
export type PetsRemovePathname = Pets["remove"]["pathname"];
export type PetsRemoveInput = Pets["remove"]["input"];
export type PetsRemoveParsedInput = Pets["remove"]["parsedInput"];
export type PetsRemoveOutput = Pets["remove"]["output"];
export type PetsRemoveError = Pets["remove"]["error"];
/** All operations of the program. */
export interface Operations {
  create: create;
  either: either;
  wrapped: wrapped;
  ranged: ranged;
  list: list;
  download: download;
  unmarked: unmarked;
  Pets: Pets;
}
