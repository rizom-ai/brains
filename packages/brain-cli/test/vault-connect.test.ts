import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { connectInBrowser } from "../src/lib/vault-connect";

interface Asked {
  /** The brain's address the browser was sent on to. */
  url: URL;
  state: string;
  code: string;
  callback: string;
}

/** Where a browser opened at brain vault's one-time address is sent on to. */
async function sentOn(opening: string): Promise<Asked> {
  const response = await fetch(opening, { redirect: "manual" });
  const url = new URL(response.headers.get("location") ?? "");
  return {
    url,
    state: url.searchParams.get("state") ?? "",
    code: url.searchParams.get("code") ?? "",
    callback: url.searchParams.get("callback") ?? "",
  };
}

/** A browser in which the person confirms, and Studio posts the form it renders. */
function confirmingBrowser(answer: (asked: Asked) => Record<string, string>): {
  opened: string[];
  asked: Asked[];
  posted: Response[];
  open: (url: string) => Promise<void>;
  /** The last open, done: what the browser was answered. */
  done: () => Promise<void>;
} {
  const opened: string[] = [];
  const asked: Asked[] = [];
  const posted: Response[] = [];
  let last: Promise<void> = Promise.resolve();
  return {
    opened,
    asked,
    posted,
    done: (): Promise<void> => last,
    open: (url): Promise<void> => {
      last = (async (): Promise<void> => {
        opened.push(url);
        const request = await sentOn(url);
        asked.push(request);
        posted.push(
          await fetch(request.callback, {
            method: "POST",
            body: new URLSearchParams(answer(request)),
            redirect: "manual",
          }),
        );
      })();
      return last;
    },
  };
}

describe("connecting brain vault in the browser", () => {
  it("sends the browser on to the brain's Drive section, and takes the app password posted back", async () => {
    const browser = confirmingBrowser(({ state }) => ({
      state,
      username: "dav-k3x9",
      password: "s3cret pass&word",
    }));
    const said: string[] = [];

    const login = await connectInBrowser("https://brain.example", {
      openUrl: browser.open,
      out: (line) => said.push(line),
    });

    expect(login).toEqual({
      username: "dav-k3x9",
      password: "s3cret pass&word",
    });
    const [asked] = browser.asked;
    if (!asked) throw new Error("The browser was not sent on");
    expect(asked.url.origin + asked.url.pathname).toBe(
      "https://brain.example/studio/workspaces/studio%3Aaccount",
    );
    expect(asked.url.searchParams.get("section")).toBe("drive");
    expect(asked.url.searchParams.get("connect")).toBe("vault");
    expect(asked.state).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(asked.code).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    const callback = new URL(asked.callback);
    expect(callback.hostname).toBe("127.0.0.1");
    // The person compares the code and port said here with the card's.
    const told = said.join("\n");
    expect(told).toContain(`code ${asked.code}`);
    expect(told).toContain(`port ${callback.port}`);
  });

  it("opens the browser at an address here that holds no state, and sends on every browser that opens it", async () => {
    let opening = "";
    let second = 0;
    const login = connectInBrowser("https://brain.example", {
      openUrl: async (url): Promise<void> => {
        opening = url;
        const first = await sentOn(url);
        // A second browser, as when the default is not the one signed in.
        second = (await fetch(url, { redirect: "manual" })).status;
        await fetch(first.callback, {
          method: "POST",
          body: new URLSearchParams({
            state: first.state,
            username: "dav-k3x9",
            password: "secret",
          }),
          redirect: "manual",
        });
      },
      out: () => undefined,
    });

    await login;
    expect(new URL(opening).hostname).toBe("127.0.0.1");
    expect(opening).not.toContain("state");
    expect(opening).not.toContain("&");
    expect(second).toBe(302);
  });

  it("answers the post by sending the browser back to the brain, so a reload posts nothing", async () => {
    const browser = confirmingBrowser(({ state }) => ({
      state,
      username: "dav-k3x9",
      password: "secret",
    }));

    await connectInBrowser("https://brain.example", {
      openUrl: browser.open,
      out: () => undefined,
    });
    await browser.done();

    const [posted] = browser.posted;
    expect(posted?.status).toBe(303);
    expect(posted?.headers.get("location")).toBe(
      "https://brain.example/studio/workspaces/studio%3Aaccount?section=drive",
    );
  });

  it("takes nothing posted with another state, and gives up when it is not answered", async () => {
    const browser = confirmingBrowser(() => ({
      state: "someone-else-entirely",
      username: "dav-evil",
      password: "nope",
    }));

    const login = await connectInBrowser("https://brain.example", {
      openUrl: browser.open,
      out: () => undefined,
      waitMs: 300,
    });

    expect(login).toBeUndefined();
    await browser.done();
    expect(browser.posted[0]?.status).toBe(400);
  });

  it("refuses an app password the brain does not take, and waits on for one it does", async () => {
    const tried: string[] = [];
    let refused = 0;
    const login = await connectInBrowser("https://brain.example", {
      out: () => undefined,
      verify: async ({ username }): Promise<boolean> => {
        tried.push(username);
        return username === "dav-good";
      },
      openUrl: async (url): Promise<void> => {
        const sent = await sentOn(url);
        const post = (username: string): Promise<Response> =>
          fetch(sent.callback, {
            method: "POST",
            redirect: "manual",
            body: new URLSearchParams({
              state: sent.state,
              username,
              password: "pw",
            }),
          });
        refused = (await post("dav-planted")).status;
        await post("dav-good");
      },
    });

    expect(refused).toBe(400);
    expect(tried).toEqual(["dav-planted", "dav-good"]);
    expect(login).toEqual({ username: "dav-good", password: "pw" });
  });

  it("stops waiting when it is stopped", async () => {
    const stop = new AbortController();
    const waiting = connectInBrowser("https://brain.example", {
      openUrl: async () => {
        stop.abort();
      },
      out: () => undefined,
      signal: stop.signal,
    });

    expect(await waiting).toBeUndefined();
  });

  it("keeps a brain's path in the address it sends the browser to", async () => {
    const browser = confirmingBrowser(({ state }) => ({
      state,
      username: "dav-k3x9",
      password: "secret",
    }));

    await connectInBrowser("https://host.example/team", {
      openUrl: browser.open,
      out: () => undefined,
    });

    expect(browser.asked[0]?.url.href).toStartWith(
      "https://host.example/team/studio/workspaces/",
    );
  });

  it("leaves nothing waiting once connected, so the process ends with the run", async () => {
    const script = `
      import { connectInBrowser } from ${JSON.stringify(join(import.meta.dir, "..", "src", "lib", "vault-connect.ts"))};
      await connectInBrowser("https://brain.example", {
        out: () => undefined,
        openUrl: async (url) => {
          const sent = new URL((await fetch(url, { redirect: "manual" })).headers.get("location"));
          await fetch(sent.searchParams.get("callback"), {
            method: "POST",
            redirect: "manual",
            body: new URLSearchParams({ state: sent.searchParams.get("state"), username: "u", password: "p" }),
          });
        },
      });
    `;
    const started = Date.now();
    const child = Bun.spawn(["bun", "-e", script], {
      stdout: "ignore",
      stderr: "pipe",
    });
    const code = await child.exited;

    expect(code).toBe(0);
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 20_000);
});
