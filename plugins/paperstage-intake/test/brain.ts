import {
  FormAdmission,
  FormHttpHandlers,
  FormIntake,
  formDefinitionSchema,
  type FormAdmissionPolicy,
  type FormDefinition,
} from "@brains/forms";
import { paperstageMetadataSchema } from "@brains/paperstage-format";
import { defineEntity, defineEntityPackage } from "@brains/sdk/entities";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import {
  CLAIM_FORM,
  PASTE_FORM,
  applyClaim,
  createPaperstageClaimPackage,
  paperstageClaimTarget,
  pastedPaperstageTarget,
} from "../src";
import {
  CLAIM_ADMISSION,
  CLAIM_SLOTS,
  PASTE_ADMISSION,
  PASTE_SLOTS,
} from "../src/state";

/** A brain with the paperstage type and claiming, and the paste and claim forms' handlers. */
export const origin = "https://brain.test";
export const peer = "192.0.2.1";
export const start: number = Date.parse("2026-12-04T10:00:00.000Z");
export const DAY = 86_400_000;
export const policy: FormAdmissionPolicy = {
  windowSeconds: 60,
  globalRequests: 100,
  networkRequests: 50,
  globalForms: 10,
  networkForms: 5,
  globalSubmissions: 8,
  networkSubmissions: 4,
  tokenTtlSeconds: 30,
  receiptTtlSeconds: 120,
  maxEntries: 20,
};

export type Harness = ReturnType<typeof createPluginHarness>;

/** The paperstage type, as the paperstage package installs it; its frontmatter is its metadata. */
const paperstagePackage = defineEntityPackage({
  id: "paperstage",
  entities: [
    defineEntity({
      type: "paperstage",
      purpose: "A presentation in layers.",
      metadata: paperstageMetadataSchema,
    }),
  ],
});

export async function brain(
  options: { domain?: string; logger?: Logger } = {},
): Promise<{
  harness: Harness;
  now: { value: number };
}> {
  const harness = createPluginHarness({
    logger: createSilentLogger("paperstage-intake"),
    ...options,
  });
  const [paperstagePlugin] = instantiatePluginPackageDefinition(
    paperstagePackage,
    {},
    { name: "@brains/paperstage", version: "0.0.0-test" },
    { pluginId: "paperstage" },
  );
  const [claimPlugin] = instantiatePluginPackageDefinition(
    createPaperstageClaimPackage(),
    {},
    { name: "@brains/paperstage-intake", version: "0.0.0-test" },
    { pluginId: "paperstage-claims" },
  );
  if (!paperstagePlugin || !claimPlugin) throw new Error("No plugins");
  await harness.installPlugin(paperstagePlugin);
  await harness.installPlugin(claimPlugin);
  return { harness, now: { value: start } };
}

export function handlers(
  harness: Harness,
  now: { value: number },
  which: "paste" | "claim",
): { http: FormHttpHandlers; admission: FormAdmission } {
  const state = harness.getMockShell().getRuntimeState();
  const form = which === "paste" ? PASTE_FORM : CLAIM_FORM;
  const definition: FormDefinition = formDefinitionSchema.parse(
    form.definition,
  );
  const admission = new FormAdmission(
    state,
    policy,
    which === "paste" ? PASTE_ADMISSION : CLAIM_ADMISSION,
    () => now.value,
  );
  const entities = harness.getEntityService();
  const common = {
    form: definition,
    admission,
    entities,
    state,
    enqueueNotification: async (): Promise<void> => {},
    now: (): number => now.value,
  };
  const intake =
    which === "paste"
      ? new FormIntake({
          ...common,
          target: pastedPaperstageTarget,
          slots: PASTE_SLOTS,
        })
      : new FormIntake({
          ...common,
          target: paperstageClaimTarget,
          slots: CLAIM_SLOTS,
          afterStored: async (id): Promise<void> => {
            await applyClaim(
              { entityReads: entities, entityWrites: entities },
              id,
            );
          },
        });
  const http = new FormHttpHandlers(
    definition,
    admission,
    intake,
    { origin, maxBodyBytes: 262144, readTimeoutMs: 10000 },
    {
      copy: form.copy,
      prefill: form.prefill,
      saved: form.saved,
      render: form.render,
      tokenAt: form.tokenAt,
    },
  );
  return { http, admission };
}

export async function submit(
  http: FormHttpHandlers,
  path: string,
  values: Record<string, string>,
  issued?: string,
): Promise<Response> {
  const token = issued ?? (await formToken(http, path));
  return http.handle(
    new Request(`${origin}${path}`, {
      method: "POST",
      body: new URLSearchParams({ token, ...values, website: "" }).toString(),
      headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    }),
    { remoteAddress: peer },
  );
}

/** The token a visitor posts with: the page's own, or, for a form that
 * issues it at the save, the one its token path gives. */
export async function formToken(
  http: FormHttpHandlers,
  path: string,
): Promise<string> {
  const page = await http.handle(new Request(`${origin}${path}`), {
    remoteAddress: peer,
  });
  const onPage = /name="token" value="([a-f0-9]{64})"/.exec(
    await page.text(),
  )?.[1];
  if (onPage) return onPage;
  const asked = await http.handle(
    new Request(`${origin}${path}/token`, {
      method: "POST",
      headers: { origin },
    }),
    { remoteAddress: peer },
  );
  return z.object({ token: z.string() }).parse(await asked.json()).token;
}
