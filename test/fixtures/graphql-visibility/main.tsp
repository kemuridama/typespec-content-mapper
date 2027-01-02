import "@typespec/graphql";
using GraphQL;
model User {
  @visibility(Lifecycle.Read) id: string;
  @visibility(Lifecycle.Create) password: string;
  @visibility(Lifecycle.Query) search?: string;
  name: string;
}
@query op find(user: User): User[];
@mutation op create(user: User): User;
