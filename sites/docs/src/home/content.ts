import type { DocsHomeDoorsContent } from "./doors";
import type { DocsHomeHeroContent } from "./hero";

type Door = DocsHomeDoorsContent["doors"][number];

function path(title: string, who: string, href: string): Door {
  return {
    title,
    who,
    href,
    links: [],
    firstStep: { text: null, commands: [], steps: [], note: null },
  };
}

function group(
  title: string,
  who: string,
  items: [string, string][],
  text: string | null = null,
): Door {
  return {
    title,
    who,
    href: null,
    links: items.map(([label, href]) => ({ label, href })),
    firstStep: { text, commands: [], steps: [], note: null },
  };
}

/** Starting copy only. Each page owns its own editable section in the Brain. */
export const docsHomeContent: {
  hero: DocsHomeHeroContent;
  doors: DocsHomeDoorsContent;
} = {
  doors: {
    firstStepLabel: "Rizom Brain handbook",
    heading: "Where do I start?",
    lede: "A Brain is an AI agent that works with files you control. Give it a note today and ask about it when you need it again.",
    doors: [
      path(
        "I’m new to Rizom",
        "See what a Brain can do, join one or get your own.",
        "/docs/getting-started",
      ),
      path(
        "I have a Brain",
        "Bring in your work, ask questions and share with others.",
        "/guides",
      ),
      path(
        "I run or build a Brain",
        "Install, maintain or extend a Brain for yourself or a team.",
        "/run",
      ),
    ],
  },
  hero: {
    title: "What happens to a file?",
    lede: "Follow a draft, a paper or a link from the moment you save it to the next time you use it.",
    bringHeading: "What you bring",
    brainLabel: "Your Brain",
    showsUpHeading: "Where it shows up",
    hint: "Pick an example to follow it through.",
    sources: {
      draft: "A draft in Google Docs",
      pdf: "A paper as a PDF",
      link: "A link from your open tabs",
      photo: "A photo of a whiteboard",
    },
    files: {
      note: "on-slowness.md",
      paper: "attention.md",
      link: "link/calm-technology.md",
      image: "image/whiteboard.png",
      post: "post/on-slowness.md",
    },
    destinations: {
      site: "Your site and newsletter",
      chat: "Answers in chat",
      ai: "Claude and ChatGPT",
      brains: "Other Brains you approve",
    },
    captions: {
      draft:
        "Export your draft as Markdown and save it as a note. Ask about it in Chat, or turn it into a post for your site.",
      pdf: "Upload a paper in Chat and save its text as a note. Then ask which passages support a claim.",
      link: "Save the link with a summary. Later, ask for the original source and open it to check the details.",
      photo:
        "Keep the photo as an image. If you publish a post about the meeting, you can use it as the cover.",
      chat: "Ask a question in Chat. Open the sources it cites to check the answer against your notes.",
      ai: "Connect your AI assistant to ask about the files you have permission to read.",
      brains:
        "Other Brains can ask yours questions within the access you grant them.",
      site: "If your Brain has publishing enabled, you can turn a draft into a post and include it in your newsletter.",
    },
  },
};

export const guidesContent: DocsHomeDoorsContent = {
  firstStepLabel: "Guides",
  heading: "What do you want to do?",
  lede: "Start with one note, bring in a project or connect the tools you already use.",
  doors: [
    group(
      "Start with one note",
      "Open Studio at your Brain’s address. If someone invited you, use their link to sign in first.",
      [
        [
          "Save a note and ask about it",
          "/docs/getting-started#save-your-first-note",
        ],
        ["Choose who can read it", "/docs/visibility"],
        ["Join with an invitation", "/docs/getting-started#join-a-brain"],
        ["Get back into my account", "/docs/access#lost-passkey"],
      ],
    ),
    group(
      "Bring in your work",
      "Keep the originals. Try a single file and check its audience before adding more.",
      [
        ["Bring in drafts and published writing", "/guides/writer"],
        ["Collect papers, notes and sources", "/guides/researcher"],
        ["Build a portfolio from past projects", "/guides/consultant"],
      ],
    ),
    group(
      "Work with a team",
      "Start with a decision a colleague will need to understand later.",
      [
        ["Join a team and share a decision", "/guides/team"],
        [
          "Bring in shared documents",
          "/guides/team#bring-your-shared-documents",
        ],
        ["Keep track of open work", "/guides/team#keep-track-of-the-work"],
        ["Hand over a decision", "/docs/handover"],
        ["Ask another Brain", "/docs/connect-brains"],
      ],
    ),
    group("Use your own tools", "Keep writing where you already work.", [
      ["Connect Obsidian", "/guides/obsidian"],
      ["Connect Neovim", "/guides/neovim"],
      ["Open your files as a network drive", "/docs/drive-and-obsidian"],
      ["Connect an AI assistant", "/docs/studio#connect-an-assistant"],
    ]),
    group(
      "Publish something",
      "For Brains with a website or publishing tools enabled.",
      [
        ["Turn a draft into a post", "/guides/writer#turn-a-draft-into-a-post"],
        ["Build a test with questions and results", "/guides/forms"],
        ["Set up a newsletter", "/docs/publishing-integrations#newsletter"],
        ["Check why a post isn’t live", "/docs/troubleshooting#post-not-live"],
      ],
    ),
    group(
      "Get help",
      "Keep your original files while you check what happened.",
      [
        ["Check a wrong answer", "/docs/troubleshooting#wrong-answer"],
        ["Resolve conflicting edits", "/docs/troubleshooting#sync-conflict"],
        ["Correct a note’s audience", "/docs/visibility#wrong-audience"],
        ["Find a missing control", "/docs/troubleshooting#missing-controls"],
      ],
    ),
    group(
      "Run your own Brain",
      "For the person looking after the installation.",
      [
        ["Set up and maintain a Brain", "/guides/self-hosting"],
        ["Browse setup and development topics", "/run"],
      ],
    ),
  ],
};

export const runContent: DocsHomeDoorsContent = {
  firstStepLabel: "Setup and development",
  heading: "Run your own Brain.",
  lede: "Try it on your computer first. When you’re ready to share it or keep it online around the clock, move it to a server.",
  doors: [
    group(
      "Install locally",
      "Choose what you need before you install. A recipe is a starting set of features.",
      [
        ["Choose a recipe", "/guides/self-hosting#choose-a-recipe"],
        [
          "Install and start on your computer",
          "/docs/getting-started#prerequisites",
        ],
        ["Set up model keys", "/docs/getting-started#model-keys"],
      ],
      "For notes and chat, choose `personal`. For a site and publishing, choose `professional`. For a shared workspace with a board, choose `team`.",
    ),
    group(
      "Bring in your team",
      "Make sure people can reach your Brain at its own address before inviting them.",
      [
        ["Invite people and choose roles", "/guides/team#invite-your-people"],
        ["Connect a chat channel", "/guides/team#connect-your-channel"],
        ["Help a member sign in", "/docs/access#help-a-member"],
        ["When someone leaves the team", "/docs/access#leaving"],
        [
          "Choose who can read imported notes",
          "/guides/self-hosting#bring-a-folder",
        ],
      ],
    ),
    group("Keep it running", "A folder of synced files is not a full backup.", [
      [
        "Back up and recover a Brain",
        "/guides/self-hosting#back-up-and-recover-a-local-brain",
      ],
      ["Put your Brain online", "/docs/deployment-guide"],
      ["Configure Git sync", "/docs/directory-sync-git"],
      ["Upgrade safely", "/guides/self-hosting#upgrade-a-local-brain"],
      [
        "Review guest access and spending",
        "/docs/interface-setup#switching-guest-chat-on",
      ],
      ["Troubleshoot a problem", "/docs/troubleshooting"],
    ]),
    group(
      "Build on it",
      "Start with configuration. Write code when the built-in options don’t cover your needs.",
      [
        ["Configure brain.yaml", "/docs/brain-yaml-reference"],
        ["Look up a CLI command", "/docs/cli-reference"],
        ["Build a site", "/docs/external-site-authoring"],
        ["Design a theme", "/docs/theming-guide"],
        ["Write a plugin", "/docs/package-quickstart"],
        ["Search all reference pages", "/docs"],
      ],
    ),
  ],
};
