import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  RuntimeStateScopeOptions,
} from "@brains/plugins";

/** The same state, with `other` done right before it is first read. */
export function overtakenState(
  backing: IRuntimeStateNamespace,
  other: () => Promise<unknown>,
): IRuntimeStateNamespace {
  let overtaken = false;
  return {
    scoped: <T, TInput = T>(
      options: RuntimeStateScopeOptions<T, TInput>,
    ): IRuntimeStateStore<T, TInput> => {
      const store = backing.scoped(options);
      return {
        ...store,
        get: async (key): Promise<T | null> => {
          if (!overtaken) {
            overtaken = true;
            await other();
          }
          return store.get(key);
        },
      };
    },
  };
}
