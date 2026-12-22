import type { RouteDefinitionInput } from "@rizom/site";

/** Starting copy only. After first boot the brain owns site-content/activities/*.md. */
export const activitiesRoute: RouteDefinitionInput = {
  id: "activities",
  path: "/activities",
  title: "Activities — Rizom Foundation",
  description:
    "Labs, events and writing: what the Rizom Foundation does with other people, and what comes out of it.",
  layout: "default",
  navigation: { show: false },
  sections: [
    {
      id: "opening",
      template: "activities:opening",
      content: {
        label: "Rizom Foundation",
        title: "Activities",
        lede: "Labs, events and writing: what the Foundation does with other people, and what comes out of it.",
        parts: [
          {
            glyph: "team",
            term: "Labs",
            text: "Digital Autonomy",
            href: "#labs",
          },
          {
            glyph: "network",
            term: "Events",
            text: "Kick-off in early February",
            href: "#events",
          },
          {
            glyph: "file",
            term: "Writing",
            text: "Essays and presentations",
            href: "#writing",
          },
        ],
      },
    },
    {
      id: "labs",
      template: "activities:labs",
      content: {
        label: "Labs",
        heading: "One challenge, six months",
        intro:
          "A lab takes on one organization's challenge. Startups and freelancers work on it together, and the organization keeps the result in a Brain of its own.",
        upcomingLabel: "Upcoming",
        upcoming: [
          {
            when: "From October 2027",
            title: "Digital Autonomy",
            text: "The first lab, for organizations that no longer want to depend on platforms they have no say over.",
            note: "Six months of work on one challenge, chosen from those brought to the monthly meetings.",
            href: "/labs/digital-autonomy",
          },
        ],
        doors: [
          {
            label: "Bring a challenge",
            href: "/labs/digital-autonomy#challenge",
          },
          { label: "A lab at your hub →", href: "/hubs#lab" },
        ],
        previousLabel: "Previous",
        previous: [],
      },
    },
    {
      id: "events",
      template: "activities:events",
      content: {
        label: "Events",
        heading: "Where people meet",
        intro:
          "Evenings and meetings that bring people together around a shared problem.",
        upcomingLabel: "Upcoming",
        upcoming: [
          {
            when: "Early February 2027",
            title: "Digital Autonomy: kick-off",
            text: "Organizations with a challenge, startups, freelancers and people who know the subject meet each other, and say what they want to contribute to.",
          },
          {
            when: "From April 2027",
            title: "Digital Autonomy: monthly meetings",
            text: "One organization a month brings its challenge, and people who know the subject join. In person and online in turn.",
          },
        ],
        doors: [
          {
            label: "Join the kick-off",
            href: "/contact?topic=Digital%20Autonomy%20kick-off",
          },
        ],
        previousLabel: "Previous",
        previous: [
          {
            when: "11 February 2026",
            title: "Fatality! New Grounds for Collaboration",
            text: "Equals, Amsterdam",
            href: "https://luma.com/ja4kpqnn",
          },
          {
            when: "22 January 2026",
            title: "Fatality! Stop Competing, Start Building Together",
            text: "42workspace, Rotterdam",
            href: "https://luma.com/bvajwwzf",
          },
          {
            when: "28 October 2025",
            title: "Fatality! End the Fight & Start Building Together",
            text: "Taipei",
            href: "https://luma.com/ti1lnfr7",
          },
        ],
      },
    },
    { id: "writing", template: "rizom:activities-writing", dataQuery: {} },
  ],
};

/** The first lab's own page. Starting copy only. */
export const digitalAutonomyRoute: RouteDefinitionInput = {
  id: "digital-autonomy",
  path: "/labs/digital-autonomy",
  title: "Digital Autonomy — Rizom Lab",
  description:
    "The first Rizom Lab, for organizations that no longer want to depend on platforms they have no say over. Kick-off in early February 2027.",
  layout: "default",
  navigation: { show: false },
  sections: [
    {
      id: "opening",
      template: "lab:opening",
      content: {
        label: "Rizom Lab",
        title: "Digital Autonomy",
        lede: "For organizations that no longer want to depend on platforms they have no say over.",
        body: [
          "The first Rizom Lab brings them together with startups, freelancers and people who know the subject, to solve one concrete problem.",
        ],
        next: {
          label: "Kick-off",
          date: "Early February 2027",
          text: "Meet the others, hear what is going to happen, and say what you want to contribute to. The monthly meetings follow from April.",
          door: { label: "Bring a challenge ↓", href: "#challenge" },
        },
      },
    },
    {
      id: "question",
      template: "support:statement",
      content: {
        label: "The question",
        heading: "What would you want to decide yourself?",
        statement:
          "Many organizations keep their archive, their planning and now their AI on platforms that someone else can change.",
        body: [
          "The provider sets the price and the terms, and decides what the organization can take along when it leaves. A challenge starts from one such dependence: what it holds, who relies on it, and what the organization would want to decide for itself.",
        ],
      },
    },
    {
      id: "steps",
      template: "lab:steps",
      content: {
        label: "How it runs",
        heading: "From the kick-off to the lab",
        items: [
          {
            term: "Kick-off",
            when: "Early February 2027",
            text: "Organizations with a challenge, startups, freelancers and people who know the subject meet each other, and say what they want to contribute to.",
          },
          {
            term: "Monthly meetings",
            when: "April to August 2027",
            text: "One organization brings its challenge each month, in person and online in turn. Between the meetings, whoever wants to continue works on it with the people they met.",
          },
          {
            term: "The choice",
            when: "End of June 2027",
            text: "After the first three meetings, a council chooses the challenge for the lab from those brought to them.",
          },
          {
            term: "Six months of work",
            when: "From October 2027",
            text: "The organization behind that challenge pays for the lab. Startups and freelancers work on it together.",
          },
        ],
      },
    },
    {
      id: "people",
      template: "support:rows",
      content: {
        label: "Who takes part",
        heading: "What each one brings, and keeps",
        intro: "",
        items: [
          {
            glyph: "team",
            term: "The organization",
            text: "Brings the challenge and pays for the six months. It keeps the result in a Brain of its own.",
          },
          {
            glyph: "network",
            term: "Up to four startups",
            text: "Bring work that fits the challenge and put their own time into it. The organization can become their first customer.",
          },
          {
            glyph: "person",
            term: "About eight freelancers",
            text: "Do the work together with the startups, and are paid for it.",
          },
          {
            glyph: "file",
            term: "People who know the subject",
            text: "Join the meetings where their knowledge is needed.",
          },
        ],
      },
    },
    {
      id: "challenge",
      template: "lab:challenge",
      content: {
        label: "Take part",
        heading: "Bring a challenge.",
        body: [
          "Does your organization depend on platforms it has no say over? Describe what you would want to decide yourself.",
          "No challenge of your own, but you know the subject or want to work on one? [Tell us, and we invite you to the kick-off](/contact?topic=Digital%20Autonomy%20kick-off).",
        ],
        privacy:
          "The people who run the Rizom Foundation’s Brain can read what you send. We reply by email.",
        form: {
          organization: "Organization",
          name: "Your name",
          email: "Email address",
          challenge: "The challenge",
          placeholder:
            "What do you depend on today, and what would you want to decide yourself?",
          submit: "Send the challenge",
          topic: "Digital Autonomy lab: a challenge",
          confirmation:
            "The Foundation received your challenge and can reply by email.",
          error:
            "We couldn’t confirm your challenge. Please try again or use the contact form.",
          contact: "Open the contact form",
        },
      },
    },
  ],
};
