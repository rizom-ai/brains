import { randomInt, randomUUID } from "node:crypto";
import type { VaultLogin } from "./vault-credentials";

/** How long the browser has for the person to confirm. */
const CONNECT_WAIT_MS = 10 * 60_000;

/** Letters and digits a person compares at a glance: no 0/O, no 1/I/L. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A short code shown here and on the brain's Connect card, to compare. */
function confirmCode(): string {
  const pick = (): string =>
    CODE_LETTERS.charAt(randomInt(CODE_LETTERS.length));
  return `${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}`;
}

export interface ConnectDeps {
  /** Open an address in the person's browser. */
  openUrl(url: string): Promise<void>;
  out(line: string): void;
  /**
   * Whether the brain takes an app password. One it does not take is
   * refused and the wait goes on: a post from someone else on this computer,
   * who read where brain vault waits, hands nothing it can use.
   */
  verify?(login: VaultLogin): Promise<boolean>;
  /** Stops the waiting, as Ctrl+C does. */
  signal?: AbortSignal;
  waitMs?: number;
}

/**
 * Connect brain vault to a brain in the browser, as Obsidian's Connect does:
 * brain vault waits on this computer, the brain's Drive section opens with
 * where it waits and a code to compare, and once the person confirms there,
 * the brain posts a new app password back. Nothing when it is not answered
 * in time, or stopped.
 *
 * The browser is opened at an address here that sends it on to the brain,
 * so the state is not in the brain's address in a command line. That
 * address is in one, though: someone else on this computer can read it and
 * post an app password first. One the brain does not take is refused;
 * one that works is someone's own on that brain, which the card's "do not if
 * you did not just run it" is left to guard against.
 */
export async function connectInBrowser(
  /** The brain's address, as the person reads it: no `/dav/`. */
  brain: string,
  deps: ConnectDeps,
): Promise<VaultLogin | undefined> {
  const state = randomUUID().replaceAll("-", "");
  const start = `/start-${randomUUID().replaceAll("-", "")}`;
  const code = confirmCode();
  let answer: ((login: VaultLogin | undefined) => void) | undefined;
  const answered = new Promise<VaultLogin | undefined>((resolveAnswer) => {
    answer = resolveAnswer;
  });
  const account = encodeURIComponent("studio:account");
  const drive = `${brain}/studio/workspaces/${account}?section=drive`;
  let askUrl = "";
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      // Every browser that opens it while brain vault waits: the default one
      // may not be the one signed in to the brain.
      if (request.method === "GET" && pathname === start) {
        return Response.redirect(askUrl, 302);
      }
      if (request.method !== "POST") return new Response(null, { status: 404 });
      const form = await request.formData().catch(() => undefined);
      const field = (name: string): string | undefined => {
        const value = form?.get(name);
        return typeof value === "string" && value !== "" ? value : undefined;
      };
      const username = field("username");
      const password = field("password");
      // Only the answer to this request: a post with another state is not.
      if (field("state") !== state || !username || !password) {
        return new Response(null, { status: 400 });
      }
      const login = { username, password };
      if (deps.verify && !(await deps.verify(login))) {
        return new Response(
          "The brain did not take that app password. brain vault waits on.",
          { status: 400 },
        );
      }
      answer?.(login);
      // Back to the brain: reloading that page posts nothing again.
      return Response.redirect(drive, 303);
    },
  });
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    const callback = `http://127.0.0.1:${server.port}/`;
    const params = new URLSearchParams({
      connect: "vault",
      state,
      code,
      callback,
    });
    askUrl = `${drive}&${params.toString()}`;
    const opening = `http://127.0.0.1:${server.port}${start}`;
    deps.out(
      [
        `Confirm in your brain, in the browser: the Connect card there shows code ${code} and port ${server.port}. Connect only if both match.`,
        `If no browser opens, open ${opening} yourself.`,
        "A brain from before Connect for brain vault shows no Connect card: create an app password in its Drive section and run brain vault on a terminal to enter it.",
      ].join("\n"),
    );
    const stopped = new Promise<undefined>((resolveStopped) => {
      if (deps.signal?.aborted) resolveStopped(undefined);
      deps.signal?.addEventListener("abort", () => resolveStopped(undefined), {
        once: true,
      });
    });
    const timedOut = new Promise<undefined>((resolveLate) => {
      late = setTimeout(
        () => resolveLate(undefined),
        deps.waitMs ?? CONNECT_WAIT_MS,
      );
    });
    // Not waited for: a browser that does not open is said above.
    void deps.openUrl(opening).catch(() => undefined);
    return await Promise.race([answered, stopped, timedOut]);
  } finally {
    // Nothing left waiting: the process ends when the run does.
    if (late !== undefined) clearTimeout(late);
    await server.stop(true);
  }
}

/**
 * Open an address in the person's browser, as the system does, with no
 * shell between that could read the address's `&` as its own.
 */
export async function openInBrowser(url: string): Promise<void> {
  const command =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["rundll32", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  const opened = Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
  await opened.exited;
}
