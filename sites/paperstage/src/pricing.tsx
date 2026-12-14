/** @jsxImportSource react */
import type { JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";
import { Paragraph } from "./about";

/* The Pricing page: Free and Paid as two cards, why there is a paid plan,
   and the waitlist. Its words are the brain's; these are its starting copy. */

type PlanSchema = z.ZodObject<{
  name: z.ZodString;
  tag: z.ZodString;
  price: z.ZodString;
  per: z.ZodString;
  summary: z.ZodString;
  features: z.ZodArray<z.ZodString>;
  fine: z.ZodString;
}>;

const planSchema: PlanSchema = z.object({
  name: z.string(),
  /** A word beside the name, such as "Not open yet"; empty for none. */
  tag: z.string(),
  price: z.string(),
  /** What the price is per, and any other way to pay. */
  per: z.string(),
  summary: z.string(),
  features: z.array(z.string()),
  /** The small print under the list; empty for none. */
  fine: z.string(),
});
type Plan = z.infer<typeof planSchema>;

const plansSchema: z.ZodObject<{
  heading: z.ZodString;
  intro: z.ZodString;
  plans: z.ZodArray<PlanSchema>;
}> = z.object({
  heading: z.string(),
  intro: z.string(),
  plans: z.array(planSchema),
});
type Plans = z.infer<typeof plansSchema>;

export const plansContent: Plans = {
  heading: "Pricing",
  intro:
    "Free has everything you need to make and give a talk. Paid adds four things.",
  plans: [
    {
      name: "Free",
      tag: "",
      price: "$0",
      per: "",
      summary: "Not a trial. It doesn't run out.",
      features: [
        "The editor, every stage and every shelf",
        "Five drawings a day, with a verified email",
        "Write it, Play and presenter view",
        "Save as PDF",
        "Public and unlisted links",
        "The gallery and My paperstages",
      ],
      fine: "",
    },
    {
      name: "Paid",
      tag: "Not open yet",
      price: "$10",
      per: "a month, or $96 a year",
      summary:
        "Cancel any time. No account: it goes with the email you sign in with.",
      features: [
        "Private paperstages: encrypted in your browser, and only the link opens them",
        "Agent access: your AI agent writes and updates paperstages over MCP",
        "Your brand: your logo, colors and type on a stage of your own",
        "25 drawings a day",
      ],
      fine: "Talks you make while subscribed keep working after the subscription ends.",
    },
  ],
};

function PlanCard({ plan }: { plan: Plan }): JSX.Element {
  return (
    <article className="ps-card ps-plan">
      <header className="ps-plan__head">
        <h2 className="ps-plan__name">{plan.name}</h2>
        {plan.tag && <span className="ps-eyebrow">{plan.tag}</span>}
      </header>
      <p className="ps-plan__price">
        <span className="ps-plan__amount">{plan.price}</span>
        {plan.per && <span className="ps-plan__per">{plan.per}</span>}
      </p>
      <p className="ps-plan__summary">{plan.summary}</p>
      <ul className="ps-plan__features">
        {plan.features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      {plan.fine && <p className="ps-plan__fine">{plan.fine}</p>}
    </article>
  );
}

function PricingPlans({ heading, intro, plans }: Plans): JSX.Element {
  return (
    <section className="ps-pricing">
      <h1>{heading}</h1>
      <p className="ps-pricing__intro">{intro}</p>
      <div className="ps-pricing__plans">
        {plans.map((plan) => (
          <PlanCard key={plan.name} plan={plan} />
        ))}
      </div>
    </section>
  );
}

export const plansSection: SectionDefinition = defineSection(
  plansSchema,
  PricingPlans,
  {
    title: "Pricing plans",
    description:
      "The Pricing page's heading and its two cards, Free and Paid: price, what each holds, and the small print.",
  },
);

const openSourceSchema: z.ZodObject<{
  heading: z.ZodString;
  paragraphs: z.ZodArray<z.ZodString>;
}> = z.object({
  heading: z.string(),
  paragraphs: z.array(z.string()),
});
type OpenSource = z.infer<typeof openSourceSchema>;

export const openSourceContent: OpenSource = {
  heading: "Open source",
  paragraphs: [
    "Paperstage is open source. The player is the [paperstage library](https://github.com/yeehaa123/paperstage), Apache-2.0, and it plays on any site. paperstage.tech runs on [Rizom](https://rizom.ai)'s open-source platform. A talk is plain markdown you can take anywhere.",
    "If Paperstage is useful to you, the paid plan is how it stays maintained. It pays for the hosting, the drawing and writing, and the time to keep the library developed.",
  ],
};

function PricingOpenSource({ heading, paragraphs }: OpenSource): JSX.Element {
  return (
    <section className="ps-pricing__open">
      <h2>{heading}</h2>
      {paragraphs.map((paragraph) => (
        <Paragraph key={paragraph} text={paragraph} />
      ))}
    </section>
  );
}

export const openSourceSection: SectionDefinition = defineSection(
  openSourceSchema,
  PricingOpenSource,
  {
    title: "Open source",
    description:
      "Why there is a paid plan: Paperstage is open source, and the plan keeps it maintained. Links as [text](address).",
  },
);

const waitlistSchema: z.ZodObject<{
  heading: z.ZodString;
  text: z.ZodString;
  label: z.ZodString;
  placeholder: z.ZodString;
  button: z.ZodString;
  joined: z.ZodString;
  invalidEmail: z.ZodString;
  rateLimited: z.ZodString;
  unavailable: z.ZodString;
  privacy: z.ZodDefault<z.ZodString>;
}> = z.object({
  heading: z.string(),
  text: z.string(),
  label: z.string(),
  placeholder: z.string(),
  button: z.string(),
  /** Said once the address is on the list, or already was. */
  joined: z.string(),
  invalidEmail: z.string(),
  rateLimited: z.string(),
  /** Said when the brain cannot take addresses. */
  unavailable: z.string(),
  /** The small print's link to the privacy page. */
  privacy: z.string().default("How we handle your email"),
});
type Waitlist = z.infer<typeof waitlistSchema>;

export const waitlistContent: Waitlist = {
  heading: "Paid isn't open yet",
  text: "Leave your email and we'll tell you when it opens.",
  label: "Email",
  placeholder: "you@example.com",
  button: "Tell me when it opens",
  joined: "You're on the list. We'll email you when paid opens.",
  invalidEmail: "That doesn't look like an email address.",
  rateLimited: "Too many tries from here. Try again in an hour.",
  unavailable: "The list can't take addresses right now. Try again later.",
  privacy: "How we handle your email",
};

/** The site's privacy page, linked in the small print. */
const PRIVACY = "/privacy";

/** Where the brain keeps the list: its notice (GET) and joining (POST). */
const WAITLIST_PATH = "/paperstage/waitlist";

/**
 * The form's script: it shows the brain's notice under the field before the
 * button works, so nobody joins without seeing what they consent to; then
 * it sends the address as JSON and says the answer inline.
 */
const WAITLIST_SCRIPT = `(function () {
  var form = document.currentScript.previousElementSibling;
  if (!form || form.tagName !== "FORM") return;
  var button = form.querySelector("button");
  var field = form.querySelector("input");
  var notice = form.querySelector("[data-waitlist-notice]");
  var status = form.querySelector("[role=status]");
  var say = function (key) { status.textContent = form.dataset[key] || ""; status.dataset.tone = key; };
  fetch(form.action, { headers: { Accept: "application/json" } })
    .then(function (response) { if (!response.ok) throw new Error(); return response.json(); })
    .then(function (body) { notice.textContent = body.notice; button.disabled = false; })
    .catch(function () { say("unavailable"); });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    fetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: field.value })
    })
      .then(function (response) {
        if (response.ok) { field.value = ""; return say("joined"); }
        say(response.status === 400 ? "invalidEmail" : response.status === 429 ? "rateLimited" : "unavailable");
        if (response.status === 400) field.focus();
      })
      .catch(function () { say("unavailable"); })
      .then(function () { button.disabled = false; });
  });
})();`;

export function PricingWaitlist({
  heading,
  text,
  label,
  placeholder,
  button,
  joined,
  invalidEmail,
  rateLimited,
  unavailable,
  privacy,
}: Waitlist): JSX.Element {
  return (
    <section className="ps-pricing__wait" id="waitlist">
      <h2>{heading}</h2>
      <p>{text}</p>
      <form
        className="ps-pricing__form"
        action={WAITLIST_PATH}
        method="post"
        noValidate
        data-joined={joined}
        data-invalid-email={invalidEmail}
        data-rate-limited={rateLimited}
        data-unavailable={unavailable}
      >
        <label className="ps-label" htmlFor="waitlist-email">
          {label}
        </label>
        <div className="ps-pricing__row">
          <input
            id="waitlist-email"
            className="ps-field"
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder={placeholder}
          />
          <button className="ps-btn ps-btn--primary" type="submit" disabled>
            {button}
          </button>
        </div>
        <p className="ps-pricing__notice" data-waitlist-notice="" />
        <p className="ps-pricing__status" role="status" aria-live="polite" />
        <p className="ps-pricing__fine">
          <a href={PRIVACY}>{privacy}</a>
        </p>
      </form>
      <script dangerouslySetInnerHTML={{ __html: WAITLIST_SCRIPT }} />
    </section>
  );
}

export const waitlistSection: SectionDefinition = defineSection(
  waitlistSchema,
  PricingWaitlist,
  {
    title: "Paid waitlist",
    description:
      "The waitlist under the cards: its heading, the field and button, and what it says after a visitor joins or cannot.",
  },
);

/** The Pricing page's styles, over the paper the bar brings (cards, buttons, the field). */
export const pricingCSS = `
.ps-pricing { margin: 2.5rem 0 0; }
.ps-pricing h1 { font-family: var(--font-heading); color: var(--color-heading); font-size: clamp(2rem, 5vw, 3rem); line-height: 1.1; margin: 0 0 0.6rem; }
.ps-pricing__intro { font-size: 1.1rem; line-height: 1.5; margin: 0 0 1.75rem; color: var(--color-text-muted); max-width: 40rem; }
.ps-pricing__plans { display: grid; gap: 1rem; grid-template-columns: 1fr; }
@media (min-width: 701px) { .ps-pricing__plans { grid-template-columns: 1fr 1fr; gap: 1.25rem; } }
.ps-plan { display: flex; flex-direction: column; padding: 1.4rem 1.4rem 1.5rem; }
.ps-plan__head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
.ps-plan__name { font-family: var(--font-heading); color: var(--color-heading); font-size: 1.6rem; line-height: 1.1; margin: 0; }
.ps-plan__price { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 0.5rem; margin: 0.9rem 0 0.4rem; font-family: var(--font-sans); }
.ps-plan__amount { font-family: var(--font-heading); font-size: 2.4rem; line-height: 1; color: var(--color-heading); }
.ps-plan__per { color: var(--color-text-muted); font-size: 0.95rem; }
.ps-plan__summary { margin: 0 0 1rem; font-family: var(--font-sans); font-size: 0.95rem; line-height: 1.45; color: var(--color-text-muted); }
.ps-plan__features { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--ps-line, var(--color-rule-strong)); font-family: var(--font-sans); font-size: 0.98rem; line-height: 1.4; }
.ps-plan__features li { padding: 0.6rem 0 0.6rem 1.4rem; border-bottom: 1px solid var(--ps-line, var(--color-rule-strong)); position: relative; }
.ps-plan__features li::before { content: ""; position: absolute; left: 0.15rem; top: 1.02rem; width: 0.55rem; height: 0.3rem; border: solid var(--color-accent); border-width: 0 0 2px 2px; transform: translateY(-50%) rotate(-45deg); }
.ps-plan__fine { margin: 1rem 0 0; font-family: var(--font-sans); font-size: 0.88rem; line-height: 1.45; color: var(--color-text-muted); }
.ps-pricing__open, .ps-pricing__wait { max-width: 42rem; margin: 3rem 0 0; }
.ps-pricing__open h2, .ps-pricing__wait h2 { font-family: var(--font-heading); color: var(--color-heading); font-size: 1.6rem; line-height: 1.15; margin: 0 0 0.75rem; }
.ps-pricing__open p, .ps-pricing__wait > p { font-size: 1.05rem; line-height: 1.6; margin: 0 0 0.9rem; color: var(--color-text); }
.ps-pricing__open p a { color: inherit; text-decoration: underline; text-decoration-color: var(--color-accent); text-underline-offset: 3px; }
.ps-pricing__form { margin-top: 1.25rem; }
.ps-pricing__form .ps-label { display: block; margin-bottom: 0.4rem; }
.ps-pricing__row { display: flex; flex-direction: column; gap: 0.6rem; }
@media (min-width: 701px) { .ps-pricing__row { flex-direction: row; } .ps-pricing__row .ps-field { flex: 1; min-width: 0; } .ps-pricing__row .ps-btn { height: auto; } }
.ps-pricing__row .ps-btn { min-height: 2.9rem; }
.ps-pricing__notice { margin: 0.6rem 0 0; font-family: var(--font-sans); font-size: 0.85rem; line-height: 1.45; color: var(--color-text-muted); }
.ps-pricing__notice:empty, .ps-pricing__status:empty { display: none; }
.ps-pricing__fine { margin: 0.6rem 0 0; font-family: var(--font-sans); font-size: 0.85rem; line-height: 1.45; color: var(--color-text-muted); }
.ps-pricing__fine a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.ps-pricing__status { margin: 0.75rem 0 0; font-family: var(--font-sans); font-size: 0.95rem; font-weight: 600; color: var(--color-text); }
.ps-pricing__status[data-tone="invalidEmail"], .ps-pricing__status[data-tone="rateLimited"], .ps-pricing__status[data-tone="unavailable"] { color: var(--color-accent); }
`;
