export type PetId = string;
export interface Pet {
  name: string;
}
/** Changes a pet. */
export interface updatePet {
  method: "put";
  path: "/a/{id}";
  pathname: `/a/${PetId}`;
  input: {
    /** Which one. */
    id: PetId;
    dryRun?: boolean;
    pageSize?: number;
    ifMatch?: string;
    name: string;
  };
  parsedInput: updatePet["input"] & {
    dryRun: boolean;
  };
  output: { status: 204; body: undefined };
  error: never;
}
export type UpdatePetMethod = updatePet["method"];
export type UpdatePetPath = updatePet["path"];
export type UpdatePetPathname = updatePet["pathname"];
export type UpdatePetInput = updatePet["input"];
export type UpdatePetParsedInput = updatePet["parsedInput"];
export type UpdatePetOutput = updatePet["output"];
export type UpdatePetError = updatePet["error"];
export interface whole {
  method: "post";
  path: "/b/{id}";
  pathname: `/b/${PetId}`;
  input: {
    id: PetId;
    pet: Pet;
  };
  parsedInput: whole["input"];
  output: { status: 204; body: undefined };
  error: never;
}
export type WholeMethod = whole["method"];
export type WholePath = whole["path"];
export type WholePathname = whole["pathname"];
export type WholeInput = whole["input"];
export type WholeParsedInput = whole["parsedInput"];
export type WholeOutput = whole["output"];
export type WholeError = whole["error"];
export interface uploadFile {
  method: "put";
  path: "/c";
  pathname: "/c";
  input: {
    file: Blob;
  };
  parsedInput: uploadFile["input"];
  output: { status: 204; body: undefined };
  error: never;
}
export type UploadFileMethod = uploadFile["method"];
export type UploadFilePath = uploadFile["path"];
export type UploadFilePathname = uploadFile["pathname"];
export type UploadFileInput = uploadFile["input"];
export type UploadFileParsedInput = uploadFile["parsedInput"];
export type UploadFileOutput = uploadFile["output"];
export type UploadFileError = uploadFile["error"];
export interface delete_ {
  method: "get";
  path: "/d";
  pathname: "/d";
  input: {};
  parsedInput: delete_["input"];
  output: { status: 204; body: undefined };
  error: never;
}
export type DeleteMethod = delete_["method"];
export type DeletePath = delete_["path"];
export type DeletePathname = delete_["pathname"];
export type DeleteInput = delete_["input"];
export type DeleteParsedInput = delete_["parsedInput"];
export type DeleteOutput = delete_["output"];
export type DeleteError = delete_["error"];
/** All operations of the program. */
export interface Operations {
  updatePet: updatePet;
  whole: whole;
  uploadFile: uploadFile;
  delete: delete_;
}
