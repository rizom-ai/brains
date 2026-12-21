import type { JsonObject, RouteDefinitionInput } from "@rizom/site";

const AUDIT_REQUEST =
  "Please introduce me to a facilitator for a Knowledge Audit of our hub.";

/** The hub check's questions and guidance, in the order of the method's three dimensions. */
const pairs: JsonObject[] = [
  {
    title: "Specialization",
    strength:
      "You can locate expertise among the members. Ask a member to name who they would turn to and compare lists.",
    prompts: [
      {
        label: "Finding expertise",
        question:
          "Do you know what each member is good at, beyond their line in the directory?",
        finding: "It can be hard to locate the right member.",
        inquiry: "Start by finding out what members know.",
        action:
          "Ask each member to name one thing they can help with that others rarely bring to them.",
      },
      {
        label: "Without staff",
        question:
          "Could a member find the right other member without asking hub staff?",
        finding: "Members may depend on staff to find each other.",
        inquiry: "Check how members find each other.",
        action:
          "Pick three recent introductions. For each, ask how the member could have found the other without you.",
      },
    ],
  },
  {
    title: "Credibility",
    strength:
      "You see advice travel between members and know what came of it. Check whether a member would describe the same routes.",
    prompts: [
      {
        label: "Judgment",
        question:
          "Do members act on advice from members they didn’t already know?",
        finding:
          "Advice may only travel between members who already know each other.",
        inquiry: "Look at whose advice members act on.",
        action:
          "Ask a member about the last advice they followed from another member, and what made them trust it.",
      },
      {
        label: "Follow-through",
        question:
          "After you introduce two members, do you hear whether anything came of it?",
        finding: "What comes of an introduction often goes unrecorded.",
        inquiry: "Check what happens after an introduction.",
        action:
          "After the next introduction, note in one line what came of it a month later.",
      },
    ],
  },
  {
    title: "Coordination",
    strength:
      "You see questions reach the right member without one person in between. Ask a new member to trace the last question they needed help with.",
    prompts: [
      {
        label: "Access",
        question:
          "If the person who makes most introductions left, would introductions continue?",
        finding: "Introductions may depend on one person.",
        inquiry: "Check who the introductions run through.",
        action:
          "Trace a recent request for help. If the same person keeps passing questions on, try a direct introduction between members.",
      },
      {
        label: "Outside questions",
        question:
          "Does a question from outside the hub reach the member who can answer it?",
        finding: "Outside questions may stop at the front desk.",
        inquiry: "Check where outside questions end up.",
        action:
          "Take a question the hub received last month. Trace where it went and who answered.",
      },
    ],
  },
];

/** Starting copy only. After first boot the brain owns site-content/hubs/*.md. */
export const hubsRoute: RouteDefinitionInput = {
  id: "hubs",
  path: "/hubs",
  title: "Hubs and networks — Rizom",
  description:
    "A network without a center still needs what the center provided: memory, coordination and judgment. Try the two-minute hub memory check.",
  layout: "default",
  navigation: { show: false },
  sections: [
    {
      id: "research",
      template: "hubs:research",
      content: {
        eyebrow: "For hubs and networks",
        title: "How hubs remember",
        lede: "A network without a center still needs what the center provided: memory, coordination and judgment. Without infrastructure, a few indispensable people carry them by hand.",
        explore: "Where a hub depends on a few people",
        tryCheck: "2-minute check",
        diagram: {
          title: "Illustrative hub map",
          question: "Question",
          answer: "Answer",
          staff: "Staff",
          away: "Away",
          previous: "Previous diagram",
          next: "Next diagram",
          captions: [
            "A hub: members around a staff desk.",
            "Every introduction runs through the staff.",
            "When that person is away, the question waits.",
            "After one introduction, two members ask each other directly.",
          ],
        },
        cap: "01 / What a hub holds",
        heading: "Between the members",
        body: [
          "What a hub adds happens between its members: introductions, shared events, knowing who to ask. Most of that sits with **a few people on the hub’s staff**.",
        ],
        dimensions: [
          {
            title: "Through the desk",
            text: "A member asks the staff, and the staff know who can help. Every introduction takes two steps and one person.",
          },
          {
            title: "When the desk is empty",
            text: "When that person is busy or has left, the question waits. Nobody else knows where to send it.",
          },
          {
            title: "Member to member",
            text: "After one introduction, the two members ask each other directly. The route stays when the staff change.",
          },
        ],
        sources: [{ label: "How the method works →", href: "/method#science" }],
      },
    },
    {
      id: "check",
      template: "hubs:check",
      content: {
        cap: "02 / Two-minute check",
        title: "Hub memory",
        intro:
          "Think about the past month. Answer six questions from your own seat at the hub.",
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
          "This profile reflects your answers alone. It’s a starting point for discussion, not a validated assessment of your hub.",
        invitation: {
          title: "How do your members see it?",
          intro:
            "The Rizom Foundation can connect you with a facilitator to compare perspectives in a full [Knowledge Audit](#method) of your hub.",
          privacy:
            "Only your name and email go to the Foundation. Your answers stay in this tab.",
          name: "Your name",
          email: "Email address",
          submit: "Request an introduction",
          topic: AUDIT_REQUEST,
          confirmation:
            "The Foundation received your request and can reply by email.",
          error:
            "We couldn’t confirm your request. Please try again or use the contact form.",
          contact: "Open the contact form",
        },
        worksheet: {
          title: "Hub exercise: trace one introduction",
          intro:
            "Pick an introduction from the past month. Ask everyone involved to answer these questions separately, then compare notes.",
          download: "Download the exercise (.md)",
          file: "rizom-trace-one-introduction.md",
          questions: [
            "What did the member need?",
            "Who did they ask first? Where did the request go next?",
            "Who made the introduction, and why that member?",
            "Where could another member find that route now?",
          ],
          followup:
            "Draw an arrow from each member to whoever they asked. If the arrows converge on one person, check their role. If they usually answer, pair them with a second person at the hub. If they pass requests on, ask them to introduce the two members directly.",
          fields: [],
        },
      },
    },
    {
      id: "audit",
      template: "hubs:audit",
      content: {
        cap: "03 / A Knowledge Audit for your hub",
        title: "From one seat to a shared map.",
        body: [
          "The check asks what you know about your own hub. A Knowledge Audit compares answers across the members.",
          "The hub leaves with a knowledge map, a diagnostic report and a 30-day action plan.",
        ],
        attribution:
          "This is the Knowledge Audit the [Rizom Foundation](/) maintains for teams, with a hub’s members in place of colleagues. Hubs can apply it independently or with a facilitator. [How the audit works](/method#method).",
        stages: [
          {
            title: "Who the introductions run through",
            text: "Whether members reach each other directly, or through the same one or two people.",
          },
          {
            title: "Which expertise goes unused",
            text: "Members with relevant experience whom nobody thinks to ask.",
          },
          {
            title: "Where members and staff see it differently",
            text: "What staff believe members know about each other, set against what members report.",
          },
        ],
        actions: [
          {
            label: "Ask for a Knowledge Audit",
            href: `/contact?topic=${encodeURIComponent(AUDIT_REQUEST)}`,
          },
        ],
      },
    },
    {
      id: "lab",
      template: "hubs:lab",
      content: {
        cap: "04 / A lab at your hub",
        title: "One challenge, and the people around the hub.",
        body: [
          "An organization brings a challenge and pays for six months of work on it. Startups and freelancers from the hub’s community work on it together, and the organization keeps the result in a Brain of its own.",
          "The hub brings the space and the community. Before a lab starts, monthly meetings gather people around challenges, and the project’s Brain suggests who should be at the next one. The meetings start in April 2027, some at Microlab Eindhoven and some online, and the first lab follows from them.",
          "Does your organization depend on platforms it has no say over? Bring that challenge to a meeting.",
        ],
        links: [{ label: "Bring a challenge", href: "/challenge" }],
      },
    },
    {
      id: "memory",
      template: "hubs:memory",
      content: {
        cap: "05 / Living memory",
        title: "Keeping the map current",
        body: [
          "The hub keeps its own Brain and members bring theirs. A Brain is an open-source AI agent that answers from the notes its owner keeps. A member’s Brain can ask the hub’s Brain, and each side shares only what it chooses.",
          "A question then reaches the member who can answer it without passing through one person.",
        ],
        links: [
          { label: "Run a Brain", href: "https://docs.rizom.ai" },
          { label: "Source code", href: "https://github.com/rizom-ai/brains" },
        ],
      },
    },
  ],
};

/** Where the hubs page's lab chapter sends an organization. Starting copy only. */
export const challengeRoute: RouteDefinitionInput = {
  id: "challenge",
  path: "/challenge",
  title: "Bring a challenge — Rizom",
  description:
    "Does your organization depend on platforms it has no say over? Describe what you would want to decide yourself.",
  layout: "default",
  navigation: { show: false },
  sections: [
    {
      id: "form",
      template: "hubs:challenge",
      content: {
        eyebrow: "Rizom Lab",
        title: "Bring a challenge",
        body: [
          "Does your organization depend on platforms it has no say over? Describe what you would want to decide yourself.",
          "From April 2027, one organization a month brings its challenge to a meeting, and people who know the subject join. One of those challenges becomes the first lab.",
        ],
        privacy:
          "The people who run the Rizom Foundation’s Brain can read what you send. We reply by email.",
        organization: "Organization",
        name: "Your name",
        email: "Email address",
        challenge: "The challenge",
        placeholder:
          "What do you depend on today, and what would you want to decide yourself?",
        submit: "Send the challenge",
        topic: "A challenge for a Rizom Lab meeting.",
        confirmation:
          "The Foundation received your challenge and can reply by email.",
        error:
          "We couldn’t confirm your challenge. Please try again or use the contact form.",
        contact: "Open the contact form",
      },
    },
  ],
};
