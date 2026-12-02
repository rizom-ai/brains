import { spyOn } from "bun:test";
import {
  createPluginHarness,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import {
  baseEntitySchema,
  type ChannelDeliveryInput,
  type JobHandler,
  type WebRouteDefinition,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { parseFormMarkdown } from "@brains/forms";
import translationPackage from "@brains/translation";
import { createQuizPluginPair, type QuizService } from "./quiz-plugins";

export const origin = "https://brain.test";
export const peer = "192.0.2.1";
export const brandTest = `---
target: quiz-result
path: /brand-test
title: Brand test
thanks:
  title: Your result
steps:
  - id: identity
    title: Identity
    fields:
      - kind: choice
        id: q1
        label: Who are you?
        required: true
        options:
          - value: a
            label: Seeking
            scores:
              - dimension: identity
                outcome: seeking
                weight: 2
          - value: b
            label: Play
            scores:
              - dimension: identity
                outcome: play
  - id: you
    title: You
    fields:
      - kind: email
        id: email
        label: Email
scoring:
  dimensions:
    - id: identity
      title: Identity
      outcomes:
        - id: seeking
          title: Seeking
          body: You look for what is next.
        - id: play
          title: Play
---
Two questions about your brand.
`;

/** The brand test in Traditional Chinese: its language version, the file
 * `form/brand-test.zh-TW.yaml` next to it. */
export const brandTestZhTW = `title: 品牌測驗
thanks:
  title: 你的結果
steps:
  - id: identity
    fields:
      - id: q1
        label: 你是誰？
        options:
          - value: a
            label: 探索
          - value: b
            label: 玩耍
scoring:
  dimensions:
    - id: identity
      title: 認同
      outcomes:
        - id: seeking
          title: 探索
`;

// Legacy: the brand test as it was written with its translations block, read until migrated.
export const brandTestWithBlock: string = brandTest.replace(
  "\n---\nTwo questions",
  `\ntranslations:
  zh-TW:
    title: 品牌測驗
    thanks:
      title: 你的結果
    fields:
      q1:
        label: 你是誰？
        options:
          a: 探索
          b: 玩耍
    dimensions:
      identity:
        title: 認同
        outcomes:
          seeking:
            title: 探索\n---\nTwo questions`,
);

export type Harness = ReturnType<typeof createPluginHarness>;

/** The notifications package, which a test file hands in: only a test
 * file imports another plugin. */
type NotificationsPackage = Parameters<
  typeof instantiatePluginPackageDefinition
>[0];

/** One brain with notifications, the quiz package and a quiz in content. */
export async function quizBrain(
  notificationsPackage: NotificationsPackage,
  content: string = brandTest,
  versions: Record<string, string> = { "zh-TW": brandTestZhTW },
): Promise<{
  h: Harness;
  plugin: QuizService;
  sent: ChannelDeliveryInput[];
  handlers: Map<string, JobHandler>;
  /** Have the email transport refuse mail to an address. */
  refuse: (recipient: string) => void;
}> {
  const h = createPluginHarness({ domain: "brain.test" });
  const shell = h.getMockShell();
  const handlers = new Map<string, JobHandler>();
  spyOn(shell.getJobQueueService(), "registerHandler").mockImplementation(
    (type, handler) => {
      handlers.set(type, handler);
    },
  );
  // The brain's other plugins, unified-inbox among them, are installed.
  spyOn(shell, "getPluginPackageName").mockImplementation(
    (id) => `@brains/${id}`,
  );
  spyOn(shell, "getPluginWebRoutes").mockReturnValue([
    {
      pluginId: "studio",
      fullPath: "/studio/workspaces",
      definition: {
        path: "/studio/workspaces",
        method: "GET",
        match: "prefix",
        role: "studio-workspaces",
        public: true,
        handler: (): Response => new Response(),
      },
    },
  ]);
  shell
    .getEntityRegistry()
    .registerEntityType(
      "form",
      baseEntitySchema.partial().passthrough(),
      createTestEntityAdapter("form"),
    );
  // Language versions, as every site installs them.
  for (const type of instantiatePluginPackageDefinition(
    translationPackage,
    {},
    { name: "@brains/translation", version: "0.0.0-test" },
    { pluginId: "translation" },
  ))
    await type.register(shell);
  const sent: ChannelDeliveryInput[] = [];
  const refused = new Set<string>();
  const channels = shell.getChannelRegistry();
  channels.registerDescriptor("test-email", {
    type: "email",
    displayName: "Email",
    subjectLabel: "Email address",
  });
  channels.registerDeliveryProvider("test-email", {
    channelType: "email",
    isAvailable: async () => true,
    send: async (message) => {
      if (refused.has(message.recipient))
        return { status: "failed", failureCode: "refused" };
      sent.push(message);
      return { status: "sent" };
    },
  });
  channels.finalize();
  const [notifications] = instantiatePluginPackageDefinition(
    notificationsPackage,
    { defaultRecipient: { type: "email", address: "owner@example.com" } },
    { name: "@brains/notifications", version: "0.0.0-test" },
    { pluginId: "notifications" },
  );
  if (!notifications) throw new Error("Notifications installs no plugin");
  await notifications.register(shell);
  const [types, plugin] = createQuizPluginPair();
  for (const type of types) await type.register(shell);
  await plugin.register(shell);
  const { title, target, path } = parseFormMarkdown("brand-test", content);
  await h.getEntityService().createEntity({
    entity: {
      id: "brand-test",
      entityType: "form",
      visibility: "public",
      content,
      metadata: { title, target, path },
    },
  });
  for (const [language, version] of Object.entries(versions))
    await h.getEntityService().createEntity({
      entity: {
        id: `form:brand-test:${language}`,
        entityType: "translation",
        visibility: "public",
        content: `---\n${version}---\n`,
        metadata: {},
      },
    });
  await plugin.ready();
  return {
    h,
    plugin,
    sent,
    handlers,
    refuse: (recipient: string): void => {
      refused.add(recipient);
    },
  };
}

export function routeFor(
  plugin: QuizService,
  path: string,
  method: "GET" | "POST",
): WebRouteDefinition | undefined {
  return plugin
    .getWebRoutes()
    .find(
      (route) =>
        (route.method ?? "GET") === method &&
        route.match === "claim" &&
        route.claims?.(path),
    );
}

/** Take the quiz at a path as a visitor would: its page, then its post. */
export async function take(
  plugin: QuizService,
  path: string,
  answers: string[][],
): Promise<Response> {
  const page = await routeFor(plugin, path, "GET")?.handler(
    new Request(`${origin}${path}`),
    { remoteAddress: peer },
  );
  const token = (await page?.text())?.match(
    /name="token" value="([a-f0-9]+)"/,
  )?.[1];
  if (!token) throw new Error("Missing token");
  const post = routeFor(plugin, path, "POST");
  if (!post) throw new Error(`Nothing takes ${path}`);
  return post.handler(
    new Request(`${origin}${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams([["token", token], ...answers]),
    }),
    { remoteAddress: peer },
  );
}
