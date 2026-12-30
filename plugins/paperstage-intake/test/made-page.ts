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
    crypto,
    TextEncoder,
  };
  new Function("page", "scope", `with (page) with (scope) { ${NOTE_SCRIPT} }`)(
    window,
    scope,
  );
  await Bun.sleep(5);
}
