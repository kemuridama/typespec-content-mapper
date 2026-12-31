// The AST entry point of the compiler has no stability guarantee, so every use of it goes through here.
export { SyntaxKind } from "@typespec/compiler/ast";
export type {
  AliasStatementNode,
  EnumStatementNode,
  IdentifierNode,
  InterfaceStatementNode,
  ModelStatementNode,
  NamespaceStatementNode,
  Node,
  OperationStatementNode,
  ScalarStatementNode,
  TypeSpecScriptNode,
  UnionStatementNode,
} from "@typespec/compiler/ast";
