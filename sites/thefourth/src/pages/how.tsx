import { type JSX } from "react";
import {
  type JsonObject,
  type RouteDefinitionInput,
  type SectionDefinition,
} from "@rizom/site";
import { pageRoute, stagedIntro, type Light } from "./common";
import { KEY_SHAPES, KeyDrawing } from "../home/keys";

/**
 * How The Fourth works, told through one case: the figure that made people
 * ask, the four moves behind it, the shape every project follows, the two
 * methods (Seamless Communication and ContentDNA™), and what that means for
 * the visitor. Sam's Chinese page tells it without the case: the pattern as
 * a track of four steps, the methods drawn as a comparison and a flow, and
 * what it means as three circles round a promise.
 */

/** The How page's intro: in Chinese on a mint stage, a key in its keyhole. */
export const howIntro: SectionDefinition = stagedIntro({
  band: "mint",
  mark: "marker-white",
  art: <KeyStage />,
  glyph: <KeyGlyph />,
  heroChips: false,
});

const SEE: Light = "mustard";

const howContent = {
  intro: {
    light: "red",
    eyebrow: "How we work",
    headline: "The key is already in what you know. Here’s how we find it.",
    lede: "The best version of your story usually already exists, scattered across your team, your data and the people you serve. We gather it, keep it whole from the first conversation to the last post, and hand it to the voices your audience already listens to.",
  },
  case: {
    stat: "+30%",
    statLabel: "more visitors than the same period last year",
    label: "A case",
    text: "A public art museum’s international exhibition. High artistic value, and a public that felt it had nothing to do with them.",
    question:
      "So how did a show most people thought wasn’t for them bring them in?",
    more: { label: "Here’s how ↓", href: "#story" },
  },
  story: {
    label: "Here’s how",
    headline: "Four moves, two rounds.",
    moves: [
      {
        light: SEE,
        title: "We read who it wasn’t reaching.",
        text: "Before writing anything, we looked past the people who already visit museums, to the ones the exhibition kept missing.",
        method: {
          label: "See · Seamless Communication ↓",
          href: "#seamless",
          light: SEE,
        },
      },
      {
        light: "mint",
        title: "We matched three creators to those people.",
        text: "With ContentDNA™, we picked creators from law, history and aesthetics. Each read the same show their own way, in words their audience already trusts.",
        method: {
          label: "Reach · ContentDNA™ ↓",
          href: "#contentdna",
          light: "mint",
        },
      },
      {
        light: "red",
        title: "We read the results, and found who was still missing.",
        text: "Round one made 158K+ impressions. Then we looked at who still wasn’t coming.",
        method: {
          label: "Learn · ContentDNA™ ↓",
          href: "#contentdna",
          light: "red",
        },
      },
      {
        light: "mint",
        title: "Round two: three more creators, for them.",
        text: "The second round reached the audiences the first one missed. Visitors rose 30% on the same period last year.",
        method: {
          label: "Reach again · ContentDNA™ ↓",
          href: "#contentdna",
          light: "mint",
        },
      },
    ],
    quote: {
      text: "“Researching, choosing and monitoring creators is hard. One slip and it goes wrong. Having professionals guarding that made us feel safe.”",
      by: "Head of marketing & PR, public art museum",
    },
    aside: {
      title: "Oh, so that’s how.",
      text: "Two things made it work, and they’re behind every project we do: one team that knows your world from start to finish, and a way of finding the voices your audience already trusts.",
    },
  },
  pattern: {
    label: "The pattern",
    headline:
      "Every project follows the same shape. Get the story right, then take it further than you could alone.",
    diagramLabel:
      "How we work: three steps to get your story right, then reach that keeps expanding",
    steps: [
      {
        title: "It already exists",
        text: "In your team, your data and the people you serve.",
      },
      {
        title: "We gather it",
        text: "A Communication Diagnosis. One team learns your field from you.",
      },
      {
        title: "We keep it whole",
        text: "One story, from the first conversation to the last post.",
      },
    ],
    gather: {
      label: "See & Tell · Seamless Communication ↓",
      href: "#seamless",
      light: SEE,
    },
    reach: {
      title: "Then we take it as far as it can go.",
      text: "The right voices carry your story to people who already trust them, and each round reaches the people the last one missed.",
    },
    rings: {
      story: "Your story",
      creators: "Matched creators",
      audiences: "Their audiences",
      beyond: "People who’d never have heard of you",
    },
    reachLink: {
      label: "Reach · ContentDNA™ ↓",
      href: "#contentdna",
      light: "mint",
    },
  },
  seamless: {
    id: "seamless",
    label: "The methods behind it",
    headline: "Seamless Communication",
    tagline: "An extension of your team.",
    points: [
      {
        strong: "We read the environment.",
        text: "Culture, channels and trends, before any message is written.",
      },
      {
        strong: "We learn from you.",
        text: "Your expertise becomes the language your audience understands.",
      },
      {
        strong: "One team, start to finish.",
        text: "The people who diagnose also brief the creators and read the results.",
      },
    ],
    chainsLabel: "Handoffs compared",
    chains: [
      {
        label: "The usual way",
        links: [
          "You",
          "Agency",
          "Creative team",
          "Media buyer",
          "Creator",
          "Audience",
        ],
        note: "Five handoffs. Each one loses a little of what you meant.",
      },
      {
        label: "With us",
        lead: "You + The Fourth, one team",
        links: ["Creators", "Audience"],
        note: "Fewer handoffs. Messages that land the first time.",
      },
    ],
  },
  contentdna: {
    id: "contentdna",
    label: "The methods behind it",
    headline: "ContentDNA™",
    tagline: "You can buy followers. You can’t buy trust. But we can find it.",
    points: [
      {
        strong: "Three layers.",
        text: "Content, emotion and audience, read on both the brand and the creator.",
      },
      {
        strong: "Starts from your audience.",
        text: "Who needs to hear this, and who they already listen to.",
      },
      {
        strong: "Learns every round.",
        text: "Each result shows who is still missing.",
      },
      {
        strong: "People decide.",
        text: "Human judgment, with AI tools we’re building to scale it.",
      },
    ],
    match: {
      label: "A match, shown",
      layer: "Layer",
      left: "海獅說",
      right: "A WWII history tour",
      rows: [
        {
          layer: "Content",
          left: "A storyteller, knowledgeable without lecturing",
          right: "A tour worth discovering",
        },
        {
          layer: "Emotion",
          left: "Warm, deep, funny",
          right: "Curiosity, respect, being moved",
        },
        {
          layer: "Audience",
          left: "25–44, highly educated, greater Taipei",
          right: "Young people who pay for deep travel",
        },
      ],
      resultLabel: "Result:",
      result:
        "338K views across five videos; the tour launched and departs regularly.",
    },
  },
  benefits: {
    label: "What this means for you",
    proofLabel: "Proof:",
    items: [
      {
        light: "mustard",
        title: "A team that knows your world",
        tagline: "We learn your field from you, and work as part of your team.",
        proof:
          "Fitness certification, AI fundraising, a public museum, civic security. One team.",
        proofLink: { label: "See the cases →", href: "/who" },
        behind: {
          label: "Behind this: Seamless Communication ↓",
          href: "#seamless",
        },
      },
      {
        light: "red",
        title: "Marketing money that goes further",
        tagline: "Fewer handoffs. Messages that land the first time.",
        proof:
          "“Helped a mid-size business with a limited budget spend its marketing money well.”",
        proofBy: "(Deputy manager, fitness certification body)",
        behind: {
          label: "Behind this: Seamless Communication ↓",
          href: "#seamless",
        },
      },
      {
        light: "mint",
        title: "Voices your audience already trusts",
        tagline: "Creators matched to your audience, sharper every round.",
        proof:
          "A public art museum, visitors +30% on the same period last year.",
        behind: { label: "Behind this: ContentDNA™ ↓", href: "#contentdna" },
      },
    ],
  },
  "next-step": {
    eyebrow: "Next step",
    headline: "Tell us what you need.",
    action: { label: "Book a conversation →", href: "/work-with-us" },
  },
} satisfies Record<string, JsonObject>;

export const howRoute: RouteDefinitionInput = pageRoute(
  {
    id: "how",
    path: "/how",
    title: "How we work — The Fourth",
    description:
      "One case, four moves, two rounds: how The Fourth finds the story you already have and takes it further with Seamless Communication and ContentDNA™.",
    translations: {
      "zh-TW": {
        title: "工作方法 — The Fourth",
        description:
          "The Fourth 怎麼找出你早就擁有的故事，再透過創作者媒合與 ContentDNA 把它說得更遠。",
      },
    },
  },
  [
    { id: "intro", template: "how:intro", content: howContent.intro },
    { id: "case", template: "how:case", content: howContent.case },
    { id: "story", template: "how:story", content: howContent.story },
    { id: "pattern", template: "how:pattern", content: howContent.pattern },
    { id: "seamless", template: "how:method", content: howContent.seamless },
    {
      id: "contentdna",
      template: "how:method",
      content: howContent.contentdna,
    },
    { id: "benefits", template: "how:benefits", content: howContent.benefits },
    {
      id: "next-step",
      template: "page:next-step",
      content: howContent["next-step"],
    },
  ],
);

/** The small ring key set before the intro's marked word. */
function KeyGlyph(): JSX.Element {
  return (
    <span className="tf-intro__glyph" aria-hidden="true">
      <KeyDrawing shape={KEY_SHAPES.ring} />
    </span>
  );
}

/** A paper disc with a keyhole, a mustard key turning in it. */
function KeyStage(): JSX.Element {
  return (
    <div className="tf-keystage">
      <span className="tf-keystage__hole" />
      <span className="tf-keystage__key">
        <KeyDrawing shape={KEY_SHAPES.ring} />
      </span>
    </div>
  );
}
