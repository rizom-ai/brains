import type { JsonObject } from "@rizom/site";

const HUB_TOPIC =
  "/contact?topic=A%20Brain%20for%20a%20hub.%20Which%20hub%2C%20and%20how%20many%20members%3A";
const AUDIT_TOPIC =
  "/contact?topic=The%20Knowledge%20Audit.%20Team%20size%2C%20and%20what%20you'd%20like%20mapped%3A";
const HOSTING_TOPIC = `/contact?topic=${encodeURIComponent(
  "What would setup and monthly hosting cost? What’s included?\n\nNumber of people:\nOne question we’d like our Brain to answer:",
)}`;
const TEAM_TOPIC =
  "/contact?topic=A%20team%20Brain.%20Team%20size%2C%20and%20what%20you'd%20like%20mapped%3A";

/**
 * The words the home starts with, chapter by chapter. The brain keeps each
 * as site-content/home/<chapter>.md once edited there; until then these stand.
 */
export const homeCopy: Record<string, JsonObject> = {
  hero: {
    eyebrow: "Rizom Work",
    headline: "Heroics are not *infrastructure.*",
    lede: "When the person who chose the supplier leaves, who remembers why? We set up and host Brains for hubs and teams so the decisions, the reasons and the people to ask are easy to find.",
    doors: [
      { label: "For hubs →", href: "#hubs" },
      { label: "For teams and organizations", href: "#teams" },
      { label: "Setup and hosting", href: "#contact" },
      {
        label: "The essay behind it",
        href: "https://yeehaa.io/essays/heroics-are-not-infrastructure",
      },
    ],
  },
  science: {
    cap: "The science",
    headline: "A team's intelligence is *not the sum* of its members' talent.",
    body: [
      "Organizational psychology has one finding it keeps replicating. Intelligence lives in the team's *transactive memory system* — the shared, mostly invisible map of who knows what, whose judgment settles which questions, and how knowledge moves. Strong-memory teams outperform equally talented ones, and the gap is structural rather than personal.",
    ],
    dimensions: [
      {
        name: "Specialization",
        text: "Who knows what, and who is the only one who knows it — the expertise that leaves when they do.",
      },
      {
        name: "Credibility",
        text: "Which questions end with which person, without anyone calling a meeting.",
      },
      {
        name: "Coordination",
        text: "What reaches the right person before they have to think to ask for it.",
      },
    ],
  },
  problem: {
    cap: "Why now",
    headline: "The first thing AI runs into is *everything nobody wrote down.*",
    body: [
      "An agent cannot ask the colleague who has always known how a decision gets made, so the knowledge that used to live in a few people's heads becomes the bottleneck the moment work is handed to software. AI makes that visible faster than any reorganization did.",
    ],
  },
  hubs: {
    cap: "For hubs",
    headline: "A Brain for the hub, and one for *every member who wants it.*",
    intro:
      "Hubs lose most of what passes through them. A program ends and its lessons leave with the cohort, staff move on with the introductions that worked, and the evidence a funder asks for has to be written up afterwards.",
    steps: [
      {
        title: "A sponsor and a Brain for the hub.",
        text: "The hub itself, a network of hubs or a funder pays for the hub's Brain, seeded from what the hub already keeps: its programs, its members and the introductions that worked.",
      },
      {
        title: "Members use it from the first week.",
        text: "They ask it who knows what and tell it what happened, in the chat they already use, so the hub's memory grows without anyone writing a report.",
      },
      {
        title: "Members take a Brain of their own.",
        text: "A professional Brain for an independent, a team Brain for a startup or company in the hub: their memory, their site and an agent that works for them, theirs wherever they go next.",
      },
      {
        title: "Work routed through the network.",
        text: "Service partners offer their work to members through the network: 25% to the commons, a share to the hub that brought the work in, the rest to whoever delivers.",
      },
    ],
    cta: { label: "Talk to us about a hub", href: HUB_TOPIC },
  },
  teams: {
    cap: "For teams and organizations",
    headline: "Every team Brain starts *with a Knowledge Audit.*",
    intro:
      "A team Brain holds what the organization knows, why it decided what it did and whom to ask, and keeps that knowledge when people move on.",
    steps: [
      {
        title: "The Knowledge Audit, €5,000.",
        text: "Three weeks of interviews and a half-day mapping workshop show where the organization's knowledge sits, who knows what and where it leaks. You keep the map and the changes it points to, whether or not you go further, and the fee counts in full toward a Brain.",
      },
      {
        title: "Then the organization chooses.",
        text: "A team Brain seeded from what the audit found, on a monthly fee for hosting and upkeep; run the Brain yourself; or stop and keep the map.",
      },
    ],
    cta: { label: "Ask about the audit", href: AUDIT_TOPIC },
  },
  public: {
    cap: "Public bodies",
    headline:
      "Resilience is whether the work carries on *when the people who know are gone.*",
    body: [
      "A body that depends on a few indispensable people, or on one vendor's platform, is fragile. A team Brain it owns, runs on a small open model and can move elsewhere removes both dependencies.",
    ],
    aside:
      "Public innovation programs put a government body forward as launching customer for a challenge it has set.",
  },
  partners: {
    cap: "Partners",
    headline: "Work through a partner, *or become one.*",
    kinds: [
      {
        name: "Advisers",
        text: "Consultancies and grant advisers bring their clients in and stay involved in the audit. An audit can often be funded from the subsidies they apply for.",
      },
      {
        name: "Certified partners",
        text: "Practitioners certified by the Foundation deliver audits on the standard split: a share to whoever brought the organization in, a share to whoever does the work, and 25% to the commons.",
      },
    ],
  },
  contact: {
    headline: "What would you like *your Brain to answer?*",
    body: [
      "Share one example question and the number of people who’ll use the Brain. Leave out confidential details.",
      "We can reply by email with setup and monthly hosting costs. Asking doesn’t book an audit or commit you to paying.",
    ],
    doors: [
      { label: "Ask about hosting →", href: HOSTING_TOPIC },
      { label: "Talk to us about a hub", href: HUB_TOPIC },
      { label: "Talk to us about a team Brain", href: TEAM_TOPIC },
      {
        label: "Run a Brain yourself",
        href: "https://docs.rizom.ai/docs/getting-started",
      },
      {
        label: "Events, at the Foundation",
        href: "https://rizom.ai/foundation#events",
      },
    ],
  },
};
