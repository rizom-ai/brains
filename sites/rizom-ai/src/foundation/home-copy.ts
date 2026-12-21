import type { JsonObject } from "@rizom/site";

/**
 * The words the home starts with, chapter by chapter. The brain keeps each
 * as site-content/home/<chapter>.md once edited there; until then these stand.
 */
export const homeCopy: Record<string, JsonObject> = {
  opening: {
    headline: "Independent by nature. *Connected by choice.*",
    lede: "Many places that each own what they build, connected to each other without a center in between.",
    door: { label: "Read the case ↓", href: "#foundation-hero" },
  },
  hero: {
    eyebrow: "The case",
    headline: "The case for *collective intelligence.*",
    lede: "A world in which intelligence is collective. People and organizations hold what they know, and why, so nothing depends on one indispensable person or one platform.",
    body: [
      "Memory without a home settles wherever it is cheapest to keep: with a few indispensable people, or in a model owned by one company. The Foundation builds the commons that gives it a home instead, and tests every assumption behind it in public.",
    ],
    doors: [
      { label: "Read Common Sense →", href: "/common-sense" },
      { label: "For hubs and networks →", href: "/hubs" },
      { label: "Become a founding supporter", href: "#support" },
    ],
  },
  mission: {
    claim:
      "The Rizom Foundation works to *decenter AI,* moving intelligence back to the people and organizations it comes from.",
    body: [
      "It gives them memory of their own and connections that no one in the middle owns, so that what they know depends neither on one company's model nor on a few indispensable people. The Foundation researches and builds that infrastructure, technical and social, and holds it as a commons that cannot be sold.",
    ],
  },
  events: {
    cap: "Events",
    headline: "Roundtables, sessions *and public programs.*",
    intro:
      "Where the people around the work meet, and where anyone can see it running before deciding to support it.",
    more: { label: "All events →", href: "/events" },
  },
  // The writing chapter reads the archive and starts from copy of its own
  // (see ./writing-chapter).
  support: {
    cap: "Founding supporters",
    headline: "Start the first year, *with no say attached.*",
    intro:
      "The Foundation takes no investors, so that its work stays open for good and belongs to no one. Its first year is started by founding supporters instead. We are looking first for funds that back trustworthy AI in the public interest. We ask €50,000 in founding support, and any amount is welcome, from individuals and from organizations.",
    options: [
      {
        name: "As a gift",
        note: "once, or yearly for five years",
        text: "A person or an organization gives once or commits to a fixed amount each year for five years. For Dutch taxpayers the five-year form is fully deductible; the Foundation is applying for recognition as a public-benefit institution (ANBI).",
      },
      {
        name: "As a sponsor",
        note: "for organizations",
        text: "Everything founding supporters get, plus the sponsor's name on this site, in the code repository and at public programs, and seats at the roundtables. No say over the research, the code or the name.",
      },
    ],
    aside:
      "A pledge buys no stake and no vote. Founding supporters get a quarterly founders' letter, a pledge they can trace to the work it paid for, their name among the founders if they want it, and a place in the network.",
    pledge: { label: "Become a founding supporter", href: "/support" },
  },
  why: {
    cap: "Why a foundation",
    headline:
      "Infrastructure people depend on should not belong to *whoever happens to sell it.*",
    body: [
      "The Foundation owns the code, the method and the Rizom name, and holds them as a commons that cannot be sold. Anyone can read the code, run it for free and leave with their memory. An independent board majority decides on the license and the name, and the Foundation takes no investors.",
    ],
    figures: [
      {
        figure: "15+",
        label: "Brains in use",
        text: "Each owned by whoever runs it.",
      },
      {
        figure: "5",
        label: "Run without the founder",
        text: "Of those, so far.",
      },
      {
        figure: "1",
        label: "Lab committed",
        text: "An organization has promised to pay for it. It has not started yet.",
      },
    ],
  },
  board: {
    cap: "The board",
    headline: "Four of the five board members *are independent.*",
    text: "The board decides two things: the license the code is published under, and who may use the Rizom name. The founder chairs it and can be outvoted.",
    members: [
      { name: "Jan Hein Hoogstad", role: "Chair · founder" },
      { name: "Annebeth Wilton", role: "Secretary · independent" },
      { name: "Hans Hoogstad", role: "Treasurer · independent" },
      { name: "Henk de Jong", role: "Member · independent" },
      { name: "Ohad Gilad", role: "Member · independent" },
    ],
  },
  follow: {
    cap: "Follow",
    headline: "Essays and research, *as they are published.*",
    links: [
      {
        label: "@rizom.ai on Bluesky",
        href: "https://bsky.app/profile/rizom.ai",
      },
    ],
  },
};

/**
 * The words /events starts with: the one calendar. The brain keeps them as
 * site-content/events/calendar.md once edited there.
 */
export const calendarCopy: JsonObject = {
  cap: "Events",
  headline: "Roundtables, sessions *and public programs.*",
  intro:
    "Where the people around the work meet, and where anyone can see it running before deciding to support it.",
  items: [
    {
      kicker: "Taipei, Rotterdam, Amsterdam",
      title: "Fatality!",
      text: "Evenings where professionals stop competing and start collaborating: everyone brings a real problem instead of a pitch, and small circles work on it together. Five held so far.",
      href: "https://luma.com/user/rizom",
    },
    {
      kicker: "In person or online",
      title: "Sessions where the work is shown live",
      text: "For anyone deciding whether to support the work: see it running first, then decide.",
      href: null,
    },
    {
      kicker: "Partners, researchers, hubs and supporters",
      title: "Roundtables and dinners",
      text: "The people around the work, together. A sponsor can host a roundtable of its own.",
      href: null,
    },
    {
      kicker: "At a hub",
      title: "Public programs",
      text: "A first public program at a hub, whose memory its participants still use six months later.",
      href: null,
    },
  ],
};
