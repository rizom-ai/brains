import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  chromium,
  type Browser,
  type Locator,
  type Page,
  type Request as PageRequest,
} from "playwright-core";
import { waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";

/**
 * A new entry of every type Studio offers, written with the keyboard on the
 * whole brain: its real types, checks and store. Each key asks the brain to
 * check the entry, and its answer must leave the writing where it is.
 */

const chrome = process.env["CONSOLE_CHROMIUM_PATH"];
const built = existsSync(
  new URL(
    "../../plugins/studio/dist/ui/studio-asset-manifest.json",
    import.meta.url,
  ),
);

/** Every bundle, and every type a brain can add to them. */
const BRAIN = `brain: brain
bundleContract: capability-bundles-v1
anchor: team
kind: team
bundles: [core, media, automation, web, chat, site, publishing, federation, team]
add: [docs, action-board, calendar, wishlist, assessment, opportunity, contact]
site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"
plugins:
  directory-sync:
    autoSync: false
    initialSync: false
    seedContent: false
`;

interface Brain {
  origin: string;
  session: { name: string; value: string };
  stop(): Promise<void>;
}

/** The whole brain on a local port, with a session of its admin. */
async function startBrain(): Promise<Brain> {
  // Imported here: a run that skips this test loads no brain.
  const [preset, routes, snapshot, auth, directories] = await Promise.all([
    import("../../packages/brain-cli/test/helpers/full-preset-app"),
    import("@brains/plugins/internal/http-routes"),
    import("@brains/plugins/internal/http-route-snapshot"),
    import("@brains/auth-service"),
    import("@brains/test-utils"),
  ]);
  const directory = await directories.createTestDirectory();
  const app = preset.createFullPresetApp(directory.dir, BRAIN, (config) => ({
    ...config,
    shellConfig: {
      ...config.shellConfig,
      // No model is asked for anything.
      embedding: { enabled: false },
      encryptionKey: crypto.randomUUID(),
    },
  }));
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  const shell = app.getShell();
  const { cookie } = await auth
    .authServiceOf(shell.getAuthRegistry())
    .createAuthSession(undefined, { secure: false });
  const session = /^(?<name>[^=]+)=(?<value>[^;]+)/.exec(cookie)?.groups;
  const server = Bun.serve({
    port: 0,
    // The page keeps a request open for changes.
    idleTimeout: 0,
    hostname: "127.0.0.1",
    fetch: (request) =>
      routes
        .findHandlerRoute(
          snapshot.getHttpRouteSnapshot(shell),
          request.method,
          new URL(request.url).pathname,
        )
        ?.handler(request) ?? new Response("Not Found", { status: 404 }),
  });
  return {
    origin: `http://localhost:${server.port}`,
    session: { name: session?.["name"] ?? "", value: session?.["value"] ?? "" },
    async stop(): Promise<void> {
      await server.stop(true);
      await app.stop();
      await directory.cleanup();
    },
  };
}

/** The keys a box is given, and what it then holds. */
interface Words {
  keys: readonly string[];
  held: string;
}
const words = (text: string): Words => ({ keys: [...text], held: text });
const BY_KIND: Record<string, Words> = {
  number: words("12"),
  date: { keys: [..."02282027"], held: "2027-02-28" },
  "datetime-local": {
    keys: [..."02282027", "Tab", ..."1030A"],
    held: "2027-02-28T10:30",
  },
};
/** Fields that take one form of text. */
const BY_NAME: Record<string, Words> = {
  title: words("Quarterly plan"),
  Slug: words("quarterly-plan"),
  Year: words("2026"),
  Timezone: words("Europe/Lisbon"),
  Recurrence: words("FREQ=WEEKLY"),
  URL: words("https://example.org/plan"),
  "OG image": words("https://example.org/plan.png"),
  "Canonical URL": words("https://example.org/plan"),
};

interface Control {
  /** What the form calls it. */
  name: string;
  kind: string;
  place: Locator;
}

/** The open form's boxes and menus, in order, then its text. */
async function controlsOf(page: Page): Promise<Control[]> {
  const found = await page.evaluate(() =>
    [
      ...document.querySelectorAll<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >("form[data-studio-editor] :is(input, select, textarea)"),
    ]
      .filter(
        (control) =>
          control.checkVisibility() &&
          !control.disabled &&
          !["checkbox", "file"].includes(control.type),
      )
      .map((control, index) => {
        control.dataset["typing"] = String(index);
        return {
          name:
            control.name ||
            (control.closest('[role="group"]')?.getAttribute("aria-label") ??
              control.getAttribute("aria-label") ??
              control.type),
          kind: control.type,
        };
      }),
  );
  const writing = page.locator('.cm-content[aria-label="Writing"]');
  return [
    ...found.map((control, index) => ({
      ...control,
      place: page.locator(`[data-typing="${index}"]`),
    })),
    ...((await writing.isVisible())
      ? [{ name: "Writing", kind: "writing", place: writing }]
      : []),
  ];
}

/** Writes one control with the keyboard, and says what went wrong, if anything. */
async function write(
  page: Page,
  { name, kind, place }: Control,
  checked: () => Promise<void>,
): Promise<string[]> {
  const menu = kind === "select-one";
  // A menu that says something already, or adds to a list, is left as it is.
  if (menu && (name.startsWith("Add to") || (await place.inputValue()) !== ""))
    return [];
  // At the start of the box: a date is typed from its first part.
  await (menu ? place.focus() : place.click({ position: { x: 14, y: 10 } }));
  await place.evaluate((node) =>
    node.addEventListener(
      "focusout",
      () => node.setAttribute("data-left-while-typing", ""),
      { once: true },
    ),
  );
  const given = BY_NAME[name] ?? BY_KIND[kind] ?? words("Win the fund");
  if (menu) {
    await place.selectOption({ index: 1 });
  } else {
    for (const [index, key] of given.keys.entries()) {
      await page.keyboard.press(key);
      // As at a person's pace: the first key is checked before the next.
      if (index === 0) await checked();
    }
  }
  await checked();
  const after = await place.evaluate((node) => ({
    left:
      node.hasAttribute("data-left-while-typing") ||
      !node.contains(document.activeElement),
    holds: "value" in node ? String(node.value) : node.textContent,
  }));
  return [
    ...(after.left ? [`${name}: the cursor left`] : []),
    ...(menu || after.holds === given.held
      ? []
      : [`${name}: holds "${after.holds}", not "${given.held}"`]),
  ];
}

/** Waits until the brain has checked the entry as it is, and the page shows it. */
function checksOf(page: Page): () => Promise<void> {
  const open = new Set<PageRequest>();
  page.on("request", (request) => {
    if (request.url().endsWith("/studio/api/destination")) open.add(request);
  });
  page.on("requestfinished", (request) => open.delete(request));
  page.on("requestfailed", (request) => open.delete(request));
  const drawn = (): Promise<void> =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  return async (): Promise<void> => {
    await drawn();
    await waitUntil(() => open.size === 0, "the brain to check the entry", {
      timeoutMs: 10_000,
    });
    await drawn();
  };
}

const offeredSchema = z.object({
  types: z.array(
    z.object({
      entityType: z.string(),
      capabilities: z.object({ canCreate: z.boolean() }),
    }),
  ),
});
const typeSchema = z.object({ hasBody: z.boolean() });
const entrySchema = z.object({
  entity: z.object({ frontmatter: z.record(z.string(), z.unknown()) }),
});

/** What a new entry holds once its form is filled and saved. */
const STORED: Record<string, Record<string, unknown>> = {
  assignment: { title: "Quarterly plan", dueDate: "2027-02-28" },
  "case-study": {
    title: "Quarterly plan",
    description: "Win the fund",
    year: 2026,
  },
  doc: { title: "Quarterly plan", section: "Win the fund", order: 12 },
  event: { title: "Quarterly plan", start: "2027-02-28T10:30:00.000Z" },
  milestone: { title: "Quarterly plan", target: "2027-02-28" },
  note: { title: "Quarterly plan" },
  post: { title: "Quarterly plan", excerpt: "Win the fund" },
  review: { title: "Quarterly plan", periodEnd: "2027-02-28" },
};

describe.skipIf(!chrome || !built)("typing in a new entry", () => {
  let brain: Brain;
  let browser: Browser;
  let page: Page;
  let checked: () => Promise<void>;

  beforeAll(async () => {
    brain = await startBrain();
    browser = await chromium.launch({ executablePath: chrome ?? "" });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      locale: "en-US",
      timezoneId: "UTC",
    });
    await context.addCookies([{ ...brain.session, url: brain.origin }]);
    await context.route(
      (url) => url.origin !== brain.origin,
      (route) => route.abort(),
    );
    page = await context.newPage();
    checked = checksOf(page);
    await page.goto(`${brain.origin}/studio`);
  }, 60_000);

  afterAll(async () => {
    await browser.close();
    await brain.stop();
  });

  const read = (path: string): Promise<unknown> =>
    page.evaluate(
      async (url): Promise<unknown> => (await fetch(url)).json(),
      `/studio/api/${path}`,
    );

  /** Fills a new entry of one type, and says what went wrong on the way. */
  async function fill(entityType: string): Promise<string[]> {
    const { hasBody } = typeSchema.parse(
      await read(`schema?type=${entityType}`),
    );
    await page.goto(
      `${brain.origin}/studio/entities/${entityType}?mode=create`,
    );
    await page.locator("form[data-studio-editor]").waitFor();
    if (hasBody)
      await page.locator('.cm-content[aria-label="Writing"]').waitFor();
    const wrong: string[] = [];
    for (const control of await controlsOf(page))
      wrong.push(...(await write(page, control, checked)));
    return wrong;
  }

  test.each(Object.keys(STORED))(
    "%s: every field keeps the cursor, and what was typed is stored",
    async (entityType) => {
      expect(await fill(entityType)).toEqual([]);

      await page.getByRole("button", { name: "Create", exact: true }).click();
      await page.waitForURL(/\/quarterly-plan$/);

      const { entity } = entrySchema.parse(
        await read(`entities?type=${entityType}&id=quarterly-plan`),
      );
      expect(entity.frontmatter).toMatchObject(STORED[entityType] ?? {});
    },
    60_000,
  );

  test("every other type Studio offers: each field keeps the cursor and what was typed", async () => {
    const offered = offeredSchema
      .parse(await read("types"))
      .types.flatMap(({ entityType, capabilities }) =>
        capabilities.canCreate ? [entityType] : [],
      );
    // A project is stored under an address of its own, not this form's.
    expect(offered).toEqual(
      expect.arrayContaining([...Object.keys(STORED), "project"]),
    );

    const wrong: Record<string, string[]> = {};
    for (const entityType of offered.filter((type) => !(type in STORED))) {
      const found = await fill(entityType);
      if (found.length > 0) wrong[entityType] = found;
    }

    expect(wrong).toEqual({});
  }, 300_000);
});
