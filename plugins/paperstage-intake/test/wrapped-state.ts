import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  RuntimeStateScopeOptions,
} from "@brains/runtime-state";

/** What a store is asked for: the namespace, and what of it. */
interface Asked {
  readonly namespace: string;
  readonly call: keyof IRuntimeStateStore<unknown>;
}
type Around = <R>(asked: Asked, run: () => Promise<R>) => Promise<R>;

/** The same state, with something around each call to it. */
function wrapped(
  state: IRuntimeStateNamespace,
  around: Around,
): IRuntimeStateNamespace {
  return {
    scoped<T, TInput = T>(
      options: RuntimeStateScopeOptions<T, TInput>,
    ): IRuntimeStateStore<T, TInput> {
      const store = state.scoped(options);
      const { namespace } = options;
      const asked = <R>(
        call: Asked["call"],
        run: () => Promise<R>,
      ): Promise<R> => around({ namespace, call }, run);
      return {
        get: (key) => asked("get", () => store.get(key)),
        has: (key) => asked("has", () => store.has(key)),
        set: (key, value) => asked("set", () => store.set(key, value)),
        setIfNotExists: (key, value) =>
          asked("setIfNotExists", () => store.setIfNotExists(key, value)),
        compareAndSet: (key, expected, value) =>
          asked("compareAndSet", () =>
            store.compareAndSet(key, expected, value),
          ),
        delete: (key) => asked("delete", () => store.delete(key)),
        list: (query) => asked("list", () => store.list(query)),
        clear: (query) => asked("clear", () => store.clear(query)),
      };
    },
  };
}

/**
 * The same state, in which the first `readers` reads of one namespace all
 * return before any of them goes on: what happens at one moment, every time.
 */
export function readAtOnce(
  state: IRuntimeStateNamespace,
  namespace: string,
  readers: number,
): IRuntimeStateNamespace {
  const all = Promise.withResolvers<void>();
  let reads = 0;
  return wrapped(state, async (asked, run) => {
    const value = await run();
    if (asked.call !== "get" || asked.namespace !== namespace) return value;
    reads += 1;
    if (reads >= readers) all.resolve();
    await all.promise;
    return value;
  });
}

/** The same state, in which something else happens just before a namespace is first used. */
export function firstUseAfter(
  state: IRuntimeStateNamespace,
  namespace: string,
  happens: () => Promise<unknown>,
): IRuntimeStateNamespace {
  let happened: Promise<unknown> | undefined;
  return wrapped(state, async (asked, run) => {
    if (asked.namespace === namespace) await (happened ??= happens());
    return run();
  });
}

/** The same state, telling what one namespace is asked for, in order. */
export function watched(
  state: IRuntimeStateNamespace,
  namespace: string,
  tell: (call: Asked["call"]) => void,
): IRuntimeStateNamespace {
  return wrapped(state, async (asked, run) => {
    if (asked.namespace === namespace) tell(asked.call);
    return run();
  });
}

/** The same state as a brain has it until it stops: from then on, nothing it asks is done. */
export function untilStopped(state: IRuntimeStateNamespace): {
  state: IRuntimeStateNamespace;
  stop: () => void;
} {
  let stopped = false;
  return {
    state: wrapped(state, async (_asked, run) => {
      if (stopped) throw new Error("The brain stopped");
      return run();
    }),
    stop: (): void => {
      stopped = true;
    },
  };
}
