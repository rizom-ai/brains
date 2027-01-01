import { Window } from "happy-dom";
import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { CLAIM_FORM, galleryActions, paperstageClaimTarget } from "../src";
import { paperstageClaimSchema } from "../src/claim";
import {
  MAKER,
  OTHER,
  SIGNED_IN,
  claimIt,
  claims,
  keepMade,
  load,
  make,
  open,
  setup,
  storedPaste,
  type Setup,
} from "./editing";
import { origin, peer } from "./brain";

const STRANGER = "other@example.com";
const NOT_HERE = "Only the browser this paperstage was made in can keep it.";

/** A claim as it was stored before claims had to prove they are the maker's. */
async function claimedBefore(
  s: Setup,
  key: string,
  email: string,
  day: number,
  id = `paperstage-claim-${String(day).repeat(64).slice(0, 64)}`,
): Promise<void> {
  const receivedAt = `2026-12-0${day}T10:00:00.000Z`;
  await s.harness.getEntityService().createEntity({
    entity: {
      id,
      entityType: "paperstage-claim",
      visibility: "restricted",
      content: `---
email: ${email}
link: '${origin}/paperstage/${key}'
paperstageId: paperstage-paste-${key}
receivedAt: '${receivedAt}'
status: new
notification: sent
---
`,
      metadata: {
        title: "Paperstage claim",
        receivedAt,
        status: "new",
        notification: "sent",
      },
    },
  });
}

/** What the editor answers a browser signed in with this cookie that asks for a talk. */
const editing = async (
  s: Setup,
  key: string,
  cookie: string,
): Promise<number> => (await load(s, { key }, { cookie })).status;

/** Whether My paperstages lists a talk for this cookie. */
const lists = async (s: Setup, key: string, cookie: string): Promise<boolean> =>
  (await (await open(s, "/paperstage/mine", cookie)).text()).includes(key);

describe("claiming a talk", () => {
  it("takes more than its link: a reader who has that keeps nothing and edits nothing", async () => {
    const s = await setup();
    const { key } = await make(s);
    const refused = await claimIt(s, { key }, STRANGER);
    expect(refused.status).toBe(400);
    expect(await refused.text()).toContain(NOT_HERE);
    expect(await claims(s)).toEqual([]);
    expect((await storedPaste(s, key))?.metadata["expiresAt"]).toBeDefined();
    expect(await editing(s, key, OTHER)).toBe(401);
  });

  it("leaves a talk in the gallery to its maker", async () => {
    const s = await setup();
    const made = await make(s);
    await claimIt(s, made, MAKER, true);
    const entities = s.harness.getEntityService();
    const gallery = galleryActions({
      entityReads: entities,
      entityWrites: entities,
    });
    const claim = paperstageClaimSchema.parse((await claims(s))[0]);
    const show = (await gallery.offered([claim])).get(claim.id)?.[0];
    expect(await gallery.take(claim, show?.id ?? "")).toBe(true);

    expect((await claimIt(s, { key: made.key }, STRANGER)).status).toBe(400);
    expect(await editing(s, made.key, OTHER)).toBe(401);
    expect(await editing(s, made.key, SIGNED_IN)).toBe(200);
    expect((await storedPaste(s, made.key))?.visibility).toBe("public");
  });

  it("still leaves it to its maker to keep, after a reader tried", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    await claimIt(s, { key }, STRANGER);
    const kept = await keepMade(s, [secret], SIGNED_IN);
    expect(await kept.json()).toEqual({ kept: 1, settled: [key] });
    expect(await lists(s, key, SIGNED_IN)).toBe(true);
  });

  it("takes the token that talk was made with, and neither stores it nor shows it", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const other = await make(s, "# Another\n\n## B\n");
    const refused = await claimIt(s, { key, secret: other.secret }, STRANGER);
    expect(refused.status).toBe(400);
    expect(await refused.text()).not.toContain(other.secret);

    const claimed = await claimIt(s, { key, secret });
    expect(claimed.status).toBe(303);
    expect(claimed.headers.get("location")).not.toContain(secret);
    const stored = await claims(s);
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain(secret);
    expect(await editing(s, key, SIGNED_IN)).toBe(200);
  });

  it("is not offered by a form that cannot carry the proof", () => {
    const form = formDefinitionSchema.parse(CLAIM_FORM.definition);
    expect(paperstageClaimTarget.refuse(form)).toBeUndefined();
    const without = {
      ...form,
      steps: form.steps.map((step) => ({
        ...step,
        fields: step.fields.filter((field) => field.id !== "made"),
      })),
    };
    expect(paperstageClaimTarget.refuse(without)).toContain('"made"');
  });
});

describe("a talk claimed before a claim had to be proved", () => {
  it("stays its first claimant's, and not that of anyone who claimed it after", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    await claimedBefore(s, key, STRANGER, 3);
    await claimedBefore(s, key, MAKER, 2);
    expect(await editing(s, key, SIGNED_IN)).toBe(200);
    expect(await lists(s, key, SIGNED_IN)).toBe(true);
    expect(await editing(s, key, OTHER)).toBe(401);
    expect(await lists(s, key, OTHER)).toBe(false);
    // The browser that made it edits it as ever, signed in or not.
    expect((await load(s, { key, secret })).status).toBe(200);
  });

  it("is its maker's again once their browser claims it, if a stranger was first", async () => {
    const s = await setup();
    const made = await make(s);
    await claimedBefore(s, made.key, STRANGER, 2);
    expect((await claimIt(s, made)).status).toBe(303);
    expect(await editing(s, made.key, SIGNED_IN)).toBe(200);
    expect(await editing(s, made.key, OTHER)).toBe(401);
    expect(await lists(s, made.key, OTHER)).toBe(false);
  });

  it("stays with the email it was kept with by signing in, which took the proof then too", async () => {
    const s = await setup();
    const made = await make(s);
    await claimedBefore(
      s,
      made.key,
      MAKER,
      2,
      `paperstage-claim-kept-${made.key}`,
    );
    // Claimed once more in the same browser, with another email.
    await claimIt(s, made, STRANGER);
    expect(await editing(s, made.key, SIGNED_IN)).toBe(200);
    expect(await editing(s, made.key, OTHER)).toBe(200);
  });
});

describe("the claim page", () => {
  /** What the page posts when its visitor sends it, in a browser that kept these tokens. */
  async function sent(
    s: Setup,
    link: string,
    kept: string,
  ): Promise<Record<string, string>> {
    const html = await (
      await s.claim.handle(
        new Request(`${origin}/paperstage/claim?link=${link}`),
        { remoteAddress: peer },
      )
    ).text();
    // The proof is not the visitor's to fill in.
    expect(html).not.toContain("What this browser made it with");
    const script = /<script>(\{[\s\S]*?)<\/script>/.exec(html)?.[1];
    if (!script) throw new Error("No script");
    const window = new Window({ url: `${origin}/paperstage/claim` });
    window.document.body.innerHTML = html;
    const form = window.document.querySelector("form");
    if (!form) throw new Error("No form");
    const posted = new Promise<Record<string, string>>((resolve) => {
      form.submit = (): void =>
        resolve(
          Object.fromEntries(
            [...form.querySelectorAll("input")].map((input) => [
              input.name,
              input.value,
            ]),
          ),
        );
    });
    const scope = {
      localStorage: { getItem: (): string => kept },
      crypto,
      TextEncoder,
    };
    new Function("page", "scope", `with (page) with (scope) { ${script} }`)(
      window,
      scope,
    );
    form.dispatchEvent(new window.Event("submit", { cancelable: true }));
    return posted;
  }

  it("sends the token its browser made the talk with, of all it kept, and only that", async () => {
    const s = await setup();
    const first = await make(s);
    const second = await make(s, "# Another\n\n## B\n");
    const kept = JSON.stringify([second.secret, first.secret]);
    const post = await sent(s, first.key, kept);
    expect(post["link"]).toBe(`${origin}/paperstage/${first.key}`);
    expect(post["made"]).toBe(first.secret);
  });

  it("sends none from a browser that did not make it", async () => {
    const s = await setup();
    const { key } = await make(s);
    for (const kept of ["[]", "not a list", '{"a":1}'])
      expect((await sent(s, key, kept))["made"]).toBe("");
  });
});
