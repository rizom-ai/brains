# Conversational views

## Status

**In implementation.** Opportunities, Board and Calendar now support presentation from private Chat and page Ask. Verify each slice against the real page before merging. Cross-turn references and parity review follow separately.

## Goal

You can talk to your brain about your work and see what it is talking about. Ask for something, and the real page opens beside the conversation, showing what you asked for. Say "only River Voices" and that page narrows. What you do on the page yourself, the brain knows too.

One authoritative page per domain, multiple reusable representations, and conversation as the way to navigate and understand them. Chat hosts the existing page, not an independent copy of its business logic.

## What it is like

You are in Chat.

> **You:** What opportunities do we have coming up?
>
> **Rizom:** Twelve are open. Three are due next month: the Harbor Fund first, on the 4th.
>
> _Opportunities opens beside the conversation, as a list, the first due on top._
>
> **You:** Only the ones for River Voices.
>
> **Rizom:** Four. One has no deadline yet.
>
> _The same page now shows those four._
>
> **You:** Who are we waiting for?
>
> **Rizom:** Only the City Office, on the second one. They have not said when they decide.
>
> _The page stays as it is: this was a question, not a request to see something else._
>
> **You:** Show them as a board.
>
> _The page switches to its board. You drag one to Drafting yourself._
>
> **You:** What is left before I can send that one?
>
> **Rizom:** The budget and one letter. Shall I draft the letter?

Browser Back undoes the last change to the page. Closing the page leaves the conversation where it was.

## What exists

- Board, Opportunities and Calendar are pages with their filters, view and open item in the address. Changes to shared records are visible to authorized readers. Navigation belongs to the person and tab that asked.
- **Ask** beside such a page tells the brain which page it is and how it is filtered. The brain reads the page through the page's own read, as the person who asks.
- Each page declares its filters. The shell checks who may open it.
- Chat can keep a draft beside the conversation.

## Gaps at the start of this work

1. **An answer cannot change the page.** The connection goes one way, from the page to the brain.
2. **A question in Chat cannot open a page beside it.** Chat can show a private selection from the Library, and switches its view for a few fixed English sentences.
3. **Opportunities has no project filter.** The Board has one.

Keep the Library's reusable Board, Calendar, Timeline and Map. A page can expose those representations alongside specialist interactions. Moving to a single domain page must not strand existing filters, project links, private selections or third-party providers.

## How it works

1. You ask to see or narrow something.
2. The brain names a page and the filters for it, from the pages you may open and the filters they declare.
3. The shell checks both.
   - You may not open the page: the brain answers in words from what you may read, and names no hidden page.
   - The page has no such filter or value: the page stays as it is, and the brain says what it can filter by. It never shows a wider result as if it were what you asked.
4. The brain reads the page at the new filters. Count the entire authorized, filtered selection before display limits. The current 500-per-status agenda read is not proof of completeness. Page through the source or obtain an authoritative count; if incomplete, report that limitation and never present a subtotal as a total.
   - The read fails: the page stays as it is, and the brain says so.
5. Studio changes the page beside the conversation, as if you had chosen the filters yourself.
   - You are typing on the page: it does not move. The answer carries a link that opens the new view.
   - You are on a phone: the answer carries the link, and Back returns to the conversation.
   - You are in a room, or in another chat app: nobody's page moves. The answer can carry a link, and each person's own access decides what it opens.

Extend existing workspace Ask and query contracts only where needed. A provider describes filter meanings, allowed values, supported representations and legal transitions. It resolves dynamic values under current access, validates combinations and supplies the authoritative read. Do not infer navigability from arbitrary URL parameters or execute instructions embedded in prose. There is no second framework, new record type or static page list in the prompt.

Bind each proposed change to the initiating actor, conversation, tab, page and starting query. Discard stale, cancelled, failed or replayed responses. A manual change wins. Use the same URL and history controls as manual navigation. A read never grants write authority.

## Steps

Each step is one pull request that a person can use.

1. **Opportunities, from Ask beside it.** "Only River Voices", "show them as a board" and "due first" change the page. This adds the project filter. Shown as a working version before it is merged.
2. **Opportunities, from Chat.** The page opens beside the conversation. The conversation stays the same one.
3. **Board and Calendar.** The same, with no code for either page in Chat. Calendar distinguishes occurrences, deadlines and milestones by source, date semantics and available actions. Never turn a deadline into an event, invent a time or hide undated records. Keep recurrence, timezone and external-calendar behavior.
4. **"The first one", "those", "go back".** The brain is told what is open and in which order the page shows it. If someone changed the page's contents in the meantime, the brain says what changed before it acts on "the first one". If it is still unclear which one you mean, it asks.
5. **Prove parity before retiring anything.** Keep private selection threads, links and existing follow-ups working. Compare account isolation, encrypted references, expiry, revoked access, drafts, approvals, history, return paths and accessibility. Any retirement needs a separate decision after parity is demonstrated. Roll back conversational navigation independently of the pages.

## Rules

- Access is checked at every question and every time a page opens. A conversation never grants any.
- "Linked to River Voices" means linked to that project. What only seems relevant is offered separately and labeled so.
- What is missing is said: "one has no deadline" is not the same as none found.
- Nothing from a private conversation goes into a room.
- Changing what a page shows changes no record. Changing records, sending and publishing keep the approvals they have now.

## Proposed answers to the open questions

1. **When to show a page instead of answering in words?** When you ask to see, list or narrow something, or when the answer is more than a few items. Otherwise words. A page that is already right stays as it is.
2. **How to tell linked from relevant?** The page only ever shows linked items. Related ones are named in the answer, and you choose whether to look at them.
3. **How do you see that something changed since an earlier answer?** The page is live, so it is always current. The earlier answer keeps its words. The brain mentions the difference when you refer back to it.
4. **What stays on its own page?** Everything. The conversation opens and narrows pages, and asks for approval where the page would.

## Not in this plan

- **Understanding across everything**, such as "what is happening with River Voices?" with its sources.
- **Doing the work**, such as writing the application from the requirements and the brief.

Both need this plan's first steps, and each deserves a plan of its own once people use them.

## How we know it works

- For each authorized role, compare answer and page against independent counts, including more than 500 records in one status and a matching item beyond the first page.
- A member who asks for opportunities learns nothing about them, and no page opens.
- An unknown project, a removed page and a failed read each leave the page as it was, with a sentence that says why.
- Typing on the page is never lost.
- Two people looking at the same page never move each other's view.
- A page from a plugin the brain has never seen works without a change to Chat.
- It works by keyboard, on a phone and on a desktop, in light and dark.
