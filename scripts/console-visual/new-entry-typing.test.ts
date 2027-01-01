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
 * check the entry, and its answer must leave the writing where it is. Every
 * type offered is also made, with the least its form asks for, and with a
 * sentence under the last of its headings.
 */

const chrome = process.env["CONSOLE_CHROMIUM_PATH"];
const built = existsSync(
  new URL(
    "../../plugins/studio/dist/ui/studio-asset-manifest.json",
    import.meta.url,
  ),
);

const BUNDLES = [
  "core",
  "media",
  "automation",
  "web",
  "chat",
  "site",
  "publishing",
  "federation",
  "team",
];

/** These bundles, and everything a brain can add to them. */
const brainWith = (added: string[]): string => `brain: brain
bundleContract: capability-bundles-v1
anchor: team
kind: team
bundles: [${BUNDLES.join(", ")}]
add: [${added.join(", ")}]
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
  const [model, preset, routes, snapshot, auth, directories] =
    await Promise.all([
      import("../../packages/brain-cli/src/model/canonical-brain"),
      import("../../packages/brain-cli/test/helpers/full-preset-app"),
      import("@brains/plugins/internal/http-routes"),
      import("@brains/plugins/internal/http-route-snapshot"),
      import("@brains/auth-service"),
      import("@brains/test-utils"),
    ]);
  const directory = await directories.createTestDirectory();
  const { bundles = [], capabilities, interfaces } = model.canonicalBrain;
  const bundled = new Set(bundles.flatMap(({ members }) => members));
  const brainYaml = brainWith(
    [...capabilities, ...interfaces].flatMap(([id]) =>
      bundled.has(id) ? [] : [id],
    ),
  );
  const app = preset.createFullPresetApp(
    directory.dir,
    brainYaml,
    (config) => ({
      ...config,
      shellConfig: {
        ...config.shellConfig,
        // No model is asked for anything.
        embedding: { enabled: false },
        encryptionKey: crypto.randomUUID(),
      },
    }),
  );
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
    fetch: async (request): Promise<Response> => {
      const route = routes.findHandlerRoute(
        snapshot.getHttpRouteSnapshot(shell),
        request.method,
        new URL(request.url).pathname,
      );
      if (!route) return new Response("Not Found", { status: 404 });
      try {
        return await route.handler(request);
      } catch (error) {
        // A test names the type this happened to, and goes on to the next.
        return new Response(String(error), { status: 500 });
      }
    },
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
  Version: words("0.1"),
  segment: words("quarterly-plan"),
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
  /** Whether the form says it must be filled. */
  required: boolean;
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
          required:
            control.required ||
            Boolean(control.closest("label")?.querySelector("em")),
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
      ? [
          {
            name: "Writing",
            kind: "writing",
            required: false,
            place: writing,
          },
        ]
      : []),
  ];
}

/** Writes one control with the keyboard, and says what went wrong, if anything. */
async function write(
  page: Page,
  { name, kind, place }: Control,
  checked: () => Promise<void>,
  own: Record<string, Words> = {},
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
  const given =
    own[name] ?? BY_NAME[name] ?? BY_KIND[kind] ?? words("Win the fund");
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
    // A text may open with its type's headings, and is then written into.
    ...(menu ||
    after.holds === given.held ||
    (kind === "writing" && after.holds.includes(given.held))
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

const typesSchema = z.object({
  types: z.array(
    z.object({
      entityType: z.string(),
      createdElsewhere: z.boolean().default(false),
      capabilities: z.object({ canCreate: z.boolean() }),
    }),
  ),
});
const typeSchema = z.object({
  hasBody: z.boolean(),
  fields: z.array(z.object({ name: z.string() })),
});
const refusedSchema = z.object({
  error: z.string(),
  issues: z
    .array(z.object({ path: z.array(z.unknown()), message: z.string() }))
    .default([]),
});
const entrySchema = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string().default(""),
    contentHash: z.string(),
  }),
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

/** What the entries made with the least are called: a name no other test takes. */
const LEAST_NAMES: Record<string, Words> = {
  title: words("Yearly plan"),
  segment: words("yearly-plan"),
};

/** What the entries with a sentence of their own are called. */
const SENTENCE_NAMES: Record<string, Words> = {
  title: words("Monthly plan"),
  segment: words("monthly-plan"),
};
const SENTENCE = "Lanterns lean over the quiet harbor.";

/**
 * What a form asks for that is not a box it marks as required: a title, a
 * choice of several, or text in a form of its own.
 */
const ALSO: Record<string, (page: Page) => Promise<void>> = {
  note: (page) =>
    page
      .getByRole("textbox", { name: "Title", exact: true })
      .fill("Yearly plan"),
  "ask-content": (page) =>
    page.getByRole("textbox", { name: "Title", exact: true }).fill("Ask us"),
  "site-info": (page) =>
    page.getByRole("textbox", { name: "Title", exact: true }).fill("Harbor"),
  "refined-note": async (page) => {
    await page.getByLabel("Add Projects value").fill("Harbor");
    await page.keyboard.press("Enter");
  },
  "grouping-definitions": async (page) => {
    await page.getByRole("button", { name: "Add grouping" }).click();
    await page.getByRole("textbox", { name: / label$/ }).fill("Themes");
    await page.getByRole("textbox", { name: / key$/ }).fill("themes");
  },
  playbook: (page) =>
    writing(
      page,
      "Help someone plan a quarter.\n\n## Name the dates\n\nAsk for them.\n\nDone when:\n\n- They named the dates.\n\n## Finish\n\nThe plan has its dates.\n",
    ),
  method: (page) =>
    writing(
      page,
      "## Before you start\n\n## 1. Gather evidence\n\nRead the last plan.\n\n## How to check the outcome\n",
    ),
  form: async (page) => {
    await page.getByRole("button", { name: /^3\s*End/ }).click();
    await page.getByRole("textbox", { name: "Target" }).fill("inbox");
    await page.getByRole("button", { name: /^2\s*Questions/ }).click();
    await page.getByRole("button", { name: "Add a step" }).click();
    await page.getByRole("textbox", { name: "Title" }).fill("About you");
    await page.getByLabel("Kind of question").selectOption("text");
    await page.getByRole("button", { name: "Add a question" }).click();
    await page
      .getByRole("textbox", { name: "Question" })
      .fill("What is your name?");
  },
};

/** Writes an entry's text over what its box opened with. */
async function writing(page: Page, text: string): Promise<void> {
  await page.locator('.cm-content[aria-label="Writing"]').click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
}

/** The types a brain makes itself, or on a page of their own. */
const ELSEWHERE = [
  "action-item",
  "agent",
  "contact-request",
  "link",
  "mail-item",
  "paperstage-claim",
  "quiz-result",
  "reference",
  "swot",
];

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
    // The brain first answers what an open entry waits for: news of comments.
  }, 60_000);

  const read = (path: string): Promise<unknown> =>
    page.evaluate(
      async (url): Promise<unknown> => (await fetch(url)).json(),
      `/studio/api/${path}`,
    );

  /** Opens a new entry of one type, and says which fields its form has. */
  async function open(entityType: string): Promise<string[]> {
    const { hasBody, fields } = typeSchema.parse(
      await read(`schema?type=${entityType}`),
    );
    await page.goto(
      `${brain.origin}/studio/entities/${entityType}?mode=create`,
    );
    await page.locator("form[data-studio-editor]").waitFor();
    if (hasBody)
      await page.locator('.cm-content[aria-label="Writing"]').waitFor();
    return fields.map(({ name }) => name);
  }

  async function offered(): Promise<string[]> {
    return typesSchema
      .parse(await read("types"))
      .types.flatMap(({ entityType, capabilities, createdElsewhere }) =>
        capabilities.canCreate && !createdElsewhere ? [entityType] : [],
      );
  }

  /** Fills what the form marks as required, and what filling that reveals. */
  async function fillRequired(
    names: Record<string, Words>,
    filled: string[] = [],
  ): Promise<void> {
    await checked();
    const controls = await controlsOf(page);
    const empty = await Promise.all(
      controls.map(
        async ({ name, required, place }) =>
          required &&
          !filled.includes(name) &&
          (await place.inputValue()) === "",
      ),
    );
    const asked = controls.filter((_, index) => empty[index]);
    for (const control of asked) await write(page, control, checked, names);
    if (asked.length > 0)
      await fillRequired(names, [...filled, ...asked.map(({ name }) => name)]);
  }

  /** Makes a new entry with the least its form asks for, or says what stopped it. */
  async function make(entityType: string): Promise<string[]> {
    const fields = await open(entityType);
    await fillRequired(LEAST_NAMES);
    await ALSO[entityType]?.(page);
    await checked();
    const save = page.getByRole("button", { name: /^(Create|Save changes)$/ });
    if (!(await save.isEnabled()))
      return [await page.locator("[data-studio-save-bar]").innerText()];
    const answered = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/studio/api/entities"),
    );
    await save.click();
    const response = await answered;
    if (response.status() >= 500)
      return [`${response.status()}: ${await response.text()}`];
    if (response.status() !== 201) {
      const { error, issues } = refusedSchema.parse(await response.json());
      return [
        error,
        ...issues.map(({ path, message }) => `${path.join(".")}: ${message}`),
      ];
    }
    const { entityId } = z
      .object({ entityId: z.string() })
      .parse(await response.json());
    const { entity } = entrySchema.parse(
      await read(
        `entities?type=${entityType}&id=${encodeURIComponent(entityId)}`,
      ),
    );
    // A type with one audience for all its entries has no choice to show.
    const shown = [...fields, "visibility"];
    return Object.keys(entity.frontmatter).flatMap((name) =>
      shown.includes(name) ? [] : [`${name} was stored and never shown`],
    );
  }

  /** Deletes an entry, so that the next test can make one of its name. */
  async function remove(
    entityType: string,
    id: string,
    baseContentHash: string,
  ): Promise<void> {
    const answer = await page.evaluate(
      async ({ url, body }) => {
        const response = await fetch(url, {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body,
        });
        return response.ok ? undefined : response.text();
      },
      {
        url: `/studio/api/entities?type=${entityType}&id=${encodeURIComponent(id)}`,
        body: JSON.stringify({ confirmed: true, baseContentHash }),
      },
    );
    if (answer !== undefined) throw new Error(answer);
  }

  /**
   * Writes a sentence at the end of a new entry's text and saves it. Says
   * what the page then shows of the sentence: that it is stored, or why it
   * is refused. Undefined for a type without a text.
   */
  async function saveSentence(entityType: string): Promise<string | undefined> {
    await open(entityType);
    const box = page.locator('.cm-content[aria-label="Writing"]');
    if (!(await box.isVisible())) return undefined;
    await fillRequired(SENTENCE_NAMES);
    await ALSO[entityType]?.(page);
    await box.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(`\n\n${SENTENCE}`);
    await checked();
    const saved = page.waitForResponse(
      (response) =>
        ["POST", "PUT"].includes(response.request().method()) &&
        /\/studio\/api\/entities(?:\?|$)/u.test(response.url()),
    );
    await page
      .getByRole("button", { name: /^(Create|Save changes)$/ })
      .click({ timeout: 5_000 });
    const response = await saved;
    if (!response.ok()) {
      const bar = page.locator("[data-studio-save-bar]");
      await bar.getByText(SENTENCE).first().waitFor();
      return bar.innerText();
    }
    const { entityId } = z
      .object({ entityId: z.string() })
      .parse(await response.json());
    const { entity } = entrySchema.parse(
      await read(
        `entities?type=${entityType}&id=${encodeURIComponent(entityId)}`,
      ),
    );
    await remove(entityType, entityId, entity.contentHash);
    return entity.body.includes(SENTENCE)
      ? "stored"
      : `saved without it: ${entity.body}`;
  }

  /** Fills a new entry of one type, and says what went wrong on the way. */
  async function fill(entityType: string): Promise<string[]> {
    await open(entityType);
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
    const types = await offered();
    expect(types).toEqual(expect.arrayContaining(Object.keys(STORED)));

    const wrong: Record<string, string[]> = {};
    for (const entityType of types.filter((type) => !(type in STORED))) {
      const found = await fill(entityType);
      if (found.length > 0) wrong[entityType] = found;
    }

    expect(wrong).toEqual({});
  }, 300_000);

  // A save never answers as done while it leaves out what was written.
  test("a sentence under the last heading is stored, or refused beside Save", async () => {
    const answers: Record<string, string> = {};
    for (const entityType of await offered()) {
      const answer = await saveSentence(entityType).catch(String);
      if (answer !== undefined) answers[entityType] = answer;
    }

    expect(Object.keys(answers)).toEqual(
      expect.arrayContaining(["note", "skill", "playbook", "faq", "guide"]),
    );
    const { guide, ...others } = answers;
    expect(
      Object.entries(others).filter(([, answer]) => answer !== "stored"),
    ).toEqual([]);
    // Its last section is a list of entries, and the sentence is in none.
    expect(guide).toContain(
      `“${SENTENCE}” has no place under “Material”. “Material” takes entries, each under its own ### heading.`,
    );
  }, 300_000);

  test("every type Studio offers is made with the least its form asks for", async () => {
    const stopped: Record<string, string[]> = {};
    for (const entityType of await offered()) {
      const found = await make(entityType);
      if (found.length > 0) stopped[entityType] = found;
    }

    expect(stopped).toEqual({});
  }, 300_000);

  test("New leaves out only what is made elsewhere", async () => {
    const elsewhere = typesSchema
      .parse(await read("types"))
      .types.flatMap(({ entityType, createdElsewhere }) =>
        createdElsewhere ? [entityType] : [],
      );
    expect(elsewhere.sort()).toEqual(ELSEWHERE);

    await page.goto(`${brain.origin}/studio/entities/topic`);
    await page.locator("[data-studio-library-new]:visible").first().waitFor();
    await page.goto(`${brain.origin}/studio/entities/link`);
    await page.getByRole("heading", { name: "Links" }).first().waitFor();
    expect(await page.locator("[data-studio-library-new]").count()).toBe(0);
  }, 60_000);
});
