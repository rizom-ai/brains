import type { RouteDefinitionInput } from "@rizom/site";
import { pairs } from "./questions";

/** Starting copy only. After first boot the brain owns site-content/method/*.md. */
export const methodRoute: RouteDefinitionInput = {
  id: "method",
  path: "/method",
  title: "How teams remember — The Rizom method",
  description:
    "How Rizom maps who knows what, whose judgment a team trusts and how questions travel. Try the two-minute team memory check.",
  layout: "default",
  navigation: { show: false },
  sections: [
    {
      id: "research",
      template: "method:research",
      content: {
        eyebrow: "The Rizom method",
        title: "How teams remember",
        lede: "To see how a team uses its expertise, we trace recent decisions back to the people, conversations and notes that shaped them.",
        explore: "Explore the method",
        tryCheck: "2-minute check",
        diagram: {
          title: "Illustrative team map",
          question: "Question",
          referral: "Referral",
          answer: "Answer",
          expertise: "Expertise",
          adviser: "Adviser",
          previous: "Previous diagram",
          next: "Next diagram",
          captions: [
            "One colleague knows who to ask.",
            "Two people have the relevant expertise.",
            "Three colleagues rely on the same adviser.",
            "After an introduction, the route is direct.",
          ],
        },
        cap: "01 / The research",
        heading: "Transactive memory",
        body: [
          "You can remember a fact yourself, or you can remember who knows it. Psychologist Daniel Wegner called the way people divide this work **transactive memory**.",
          "We use the three dimensions of transactive memory that Kyle Lewis measured in teams:",
        ],
        dimensions: [
          {
            title: "Specialization",
            text: "Who knows what? Two people may have the same expertise even if only one of them gets asked.",
          },
          {
            title: "Credibility",
            text: "Whose judgment do people trust? To find out, ask whose advice they acted on and why.",
          },
          {
            title: "Coordination",
            text: "How does a question reach the right person? After one introduction, two colleagues can work together directly.",
          },
        ],
        sources: [
          {
            label: "Wegner, 1987 ↗",
            href: "https://doi.org/10.1007/978-1-4612-4634-3_9",
          },
          {
            label: "Lewis, 2003 ↗",
            href: "https://doi.org/10.1037/0021-9010.88.4.587",
          },
        ],
      },
    },
    {
      id: "check",
      template: "method:check",
      content: {
        cap: "02 / Two-minute check",
        title: "Team memory",
        intro:
          "Think about the past month. Answer six questions from your own perspective.",
        privacy: "No email needed. Your answers stay in this tab.",
        options: { yes: "Yes", partly: "Partly", no: "No", unsure: "Not sure" },
        dimensions: pairs,
        controls: {
          back: "Back",
          next: "Next",
          finish: "See my profile",
          review: "Review answers",
          reset: "Start over",
          of: "of",
        },
        profile: "Your perspective",
        explanation:
          "This profile reflects your answers alone. It’s a starting point for discussion, not a validated assessment of your team.",
        invitation: {
          title: "How does the rest of your team see it?",
          intro:
            "The Rizom Foundation can connect you with a facilitator to compare perspectives in a full [Knowledge Audit](#method).",
          privacy:
            "Only your name and email go to the Foundation. Your answers stay in this tab.",
          name: "Your name",
          email: "Email address",
          submit: "Request an introduction",
          topic: "Please introduce me to a facilitator for a Knowledge Audit.",
          confirmation:
            "The Foundation received your request and can reply by email.",
          error:
            "We couldn’t confirm your request. Please try again or use the contact form.",
          contact: "Open the contact form",
        },
        worksheet: {
          title: "Team exercise: trace one decision",
          intro:
            "Pick a decision from the past week. Ask everyone involved to answer these questions separately, then compare notes.",
          download: "Download worksheet",
          questions: [
            "What did you need to know?",
            "Who did you ask first? Where did the question go next?",
            "Whose advice did you use, and why?",
            "Where could a colleague find the reasoning now?",
          ],
          followup:
            "Draw an arrow from each person to the colleague they asked. If the arrows converge on one person, check their role. If they usually answer, try pairing them with a colleague on the next task. If they pass questions on, ask them to make an introduction.",
          fields: ["Change to try", "Who will try it", "When to review it"],
        },
      },
    },
    {
      id: "audit",
      template: "method:audit",
      content: {
        cap: "03 / The Knowledge Audit",
        title: "From individual answers to a shared map.",
        body: [
          "The self-check asks whether you know who to turn to. A Knowledge Audit compares answers across the team. It can reveal whether everyone relies on the same person, whose expertise goes unused and where people disagree about how decisions are made.",
          "The team leaves with a knowledge map, a diagnostic report and a 30-day action plan.",
        ],
        attribution:
          "The [Rizom Foundation](/foundation) develops and maintains the method. Teams can apply it independently or with a facilitator.",
        stages: [
          {
            title: "Survey and interviews",
            text: "Each person describes what others come to them for. The interviewer then traces recent decisions to see who the team actually consulted.",
          },
          {
            title: "Half-day mapping workshop",
            text: "The team draws the routes together. People correct the map, add overlooked expertise and distinguish whose advice they trust from who has authority to decide.",
          },
          {
            title: "Report and 30-day plan",
            text: "The report ranks proposed changes by cost and likely effect. The team agrees who will try each change and how to check whether it helped.",
          },
        ],
      },
    },
    {
      id: "memory",
      template: "method:memory",
      content: {
        cap: "04 / Living memory",
        title: "Keeping the map current",
        body: [
          "The team needs a record of what it decided, why, and who to ask if the circumstances change. Each contributor chooses what to share from their own notes.",
          "A [Rizom Brain](/) is an open-source AI agent that can answer questions from that shared record. The team keeps it as Markdown files and can link to work that others maintain. Our [writing index](/writing) does this with essays that stay on each author’s Brain.",
        ],
        note: "**In development:** We’re investigating whether everyday work can reveal changes in a team’s knowledge map. Today the audit relies on people describing and checking those relationships.",
        links: [
          { label: "Run a Brain", href: "https://docs.rizom.ai" },
          { label: "Source code", href: "https://github.com/rizom-ai/brains" },
        ],
      },
    },
  ],
};
