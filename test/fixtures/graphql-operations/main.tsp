import "@typespec/graphql";
using GraphQL;
@schema namespace Shop {
  model User { id: GraphQL.ID; name: string; }
  op friends(limit?: int32 = 10): User[];
  @operationFields(friends) model Person { name: string; }
  @query op user(id: string): User | null;
  interface Users {
    @mutation rename(id: string, name: string): User;
    @subscription renamed(): User;
  }
  @mutation op copied is user;
}
