import {
  type DecoratedType,
  type DecoratorApplication,
  getNamespaceFullName,
} from "@typespec/compiler";

/**
 * The decorator of a library on `type` with one of `names`. The last one wins, because those that
 * `is` copies come first. This works for libraries that do not export what their decorators set.
 */
export const libraryDecorator = <Name extends string>(
  type: DecoratedType,
  namespace: string,
  names: readonly Name[],
): { name: Name; args: DecoratorApplication["args"] } | undefined => {
  for (const { args, definition } of type.decorators.toReversed()) {
    const name = names.find((candidate) => definition?.name === `@${candidate}`);
    if (name && definition && getNamespaceFullName(definition.namespace) === namespace) {
      return { args, name };
    }
  }
  return undefined;
};
