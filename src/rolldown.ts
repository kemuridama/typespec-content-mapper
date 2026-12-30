/** A Rolldown plugin. Spelled out here so that Rolldown does not have to be installed. */
export interface TypeSpecPlugin {
  name: string;
  transform: {
    filter: { id: RegExp };
    handler: () => { code: string; moduleType: "js" };
  };
}

/**
 * Lets Rolldown and tsdown bundle declaration files that use `.tsp` files.
 *
 * Generating those makes the bundler load the `.tsp` files as JavaScript too. They only have types,
 * so this replaces them with an empty module.
 */
export function typespec(): TypeSpecPlugin {
  return {
    name: "typespec-content-mapper",
    transform: {
      filter: { id: /\.tsp$/ },
      handler: () => ({ code: "export {};", moduleType: "js" }),
    },
  };
}
