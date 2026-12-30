import { Window } from "happy-dom";
import { NOTE_SCRIPT } from "../src/page";

/** The page of a made talk, with its note's script running over what the browser keeps. */
export async function openMade(
  storage: Map<string, string>,
  key: string,
): Promise<void> {
  const window = new Window({
    url: `https://paperstage.example/paperstage/${key}?new=1`,
  });
  // The page tells its own talk by a digest, which takes as long as it takes.
  const digests: Promise<ArrayBuffer>[] = [];
  const digest: typeof crypto.subtle.digest = (algorithm, data) => {
    const digested = crypto.subtle.digest(algorithm, data);
    digests.push(digested);
    return digested;
  };
  const scope = {
    localStorage: {
      getItem: (name: string): string | null => storage.get(name) ?? null,
      setItem: (name: string, value: string): void => {
        storage.set(name, value);
      },
      removeItem: (name: string): void => {
        storage.delete(name);
      },
    },
    crypto: { subtle: { digest } },
    TextEncoder,
  };
  new Function("page", "scope", `with (page) with (scope) { ${NOTE_SCRIPT} }`)(
    window,
    scope,
  );
  await Promise.all(digests);
  await Bun.sleep(0);
}
