import type { JsonObject } from "@rizom/site";

/** Editable starting questions and guidance, in the order of the three research dimensions. */
export const pairs: JsonObject[] = [
  {
    title: "Specialization",
    strength:
      "You can locate expertise and see where cover is thin. Ask a new colleague to name the same people and compare lists.",
    prompts: [
      {
        label: "Finding expertise",
        question: "Do you know who to ask about each area of work?",
        inquiry: "Start by finding out what people know.",
        finding: "It can be hard to locate the right expertise.",
        action:
          "Ask each colleague to name one task they can help with that others rarely bring to them.",
      },
      {
        label: "Cover",
        question:
          "Is it clear which tasks have a backup and which depend on one person?",
        inquiry: "Check how much cover the team has.",
        finding: "It’s unclear which tasks depend on one person.",
        action:
          "Take next week’s tasks and name a second person who could do each one. Mark the gaps.",
      },
    ],
  },
  {
    title: "Credibility",
    strength:
      "You can explain whose judgment you trust and why. Check whether a colleague would weigh the same advice differently.",
    prompts: [
      {
        label: "Judgment",
        question:
          "When advice conflicts, is it clear whose judgment you trust?",
        inquiry: "Look at how the team weighs different views.",
        finding: "Conflicting advice can be hard to weigh.",
        action:
          "Revisit a disagreement. Ask which experience or evidence helped the team decide.",
      },
      {
        label: "Reasons for trust",
        question:
          "Can you explain what experience led you to trust that advice?",
        inquiry: "Check what leads people to trust a recommendation.",
        finding: "The reasons for trusting someone’s advice may go unstated.",
        action:
          "In the next decision note, record the experience behind the advice the team followed.",
      },
    ],
  },
  {
    title: "Coordination",
    strength:
      "You see colleagues reaching the right people in time. Ask a new colleague to trace the last question they needed help with.",
    prompts: [
      {
        label: "Access",
        question:
          "Can newcomers find help without always going through the same person?",
        finding: "Introductions may depend on one colleague.",
        inquiry: "Check how newcomers find help.",
        action:
          "Trace a recent request for help. If someone keeps passing the same question on, try a direct introduction.",
      },
      {
        label: "Timing",
        question:
          "Do colleagues with relevant experience get involved before a decision is made?",
        inquiry: "Check when people get a chance to contribute.",
        finding: "Relevant advice may arrive too late.",
        action:
          "Before the next decision, ask whose experience could change the outcome and invite them in early.",
      },
    ],
  },
];
