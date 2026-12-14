# Rizom

**Independent by nature. Connected by choice.**

Brand book · Edition 01 · Original book by Sam S.

A person can contribute an answer without giving away their notebook. A team can learn from another organisation without moving into its systems. That distinction is the basis of the product, the identity and the way we work.

[Visual standards and SVG masters](rizom-brand-system.html) · [Application review](rizom-brand-rollout.md) · [Implementation kit](../../shared/brand-rizom/README.md)

This is the illustrated edition of the [brand book](../brand.md). Update `rizom-content/BRAND.md` first, then refresh the mirror and illustrated editions. Application plates show local builds, not a deployment.

## 01 / What we stand for

**You should be able to take part without giving up control.**

An independent professional wants their thinking to travel further than their notes. A team wants the reasons behind its decisions to survive a change of personnel. Both need a way to ask for help across boundaries. Neither should have to put everything in one place first.

**What we make.** Rizom Brain is an open-source AI agent for a person or a team. It works with files you control. You can ask it questions, edit what it produces, publish selected work and connect it to other Brains.

**What we’re working towards.** Collective intelligence without a central owner. Start with one person doing useful work. Let the team keep what that person chooses to contribute. Show what a second, independent source can add.

**Why the name.** A rhizome grows from many points. Keep that idea in the relationships we draw, rather than asking visitors to learn the botany. The earlier lights metaphor becomes a small, travelling signal: attention or a question moving between distinct owners.

**The test.** Point to the owner, the contribution and the choice. If a picture or a sentence can’t tell us who chose to share what, it needs another pass.

## 02 / One name, different responsibilities

**Rizom** names the practice. Use the same wordmark everywhere. A domain suffix identifies a destination; it is not another logo.

| Name             | Responsibility                                                                                                                 | Useful next step                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Rizom Brain      | The open-source product for individuals and teams. Say “a Brain” after the first mention.                                      | Ask about a decision.                |
| Studio           | The working interface of the visitor’s Brain. Keep the actual Brain’s name visible.                                            | Write, check or save a note.         |
| Rizom Foundation | Publishes rizom.ai and stewards the commons. Make governance and research inspectable.                                         | Read the argument or examine a goal. |
| Documentation    | Explains how to use and operate a Brain. A guide starts with a person’s task, a reference with a precise question.             | Try the next step.                   |
| Rizom Work       | Commercial services provided by Rizom B.V. at rizom.work. Name the provider and distinguish service fees from software rights. | Discuss a team or hub.               |

Do not imply that Foundation support buys commercial service, that paying for hosting is required to run the code, or that one organisation controls every Brain. Use the full legal names where responsibility, licensing or payment matters.

## 03 / How we sound

**Write like the colleague who remembers why.** Start with the reader’s situation. Name a concrete object, an action and its consequence. Be curious about what is missing. Use “we” only when the speaker is clear.

| Avoid                                             | Use instead                                                                       |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| Unlock the power of your institutional knowledge. | Friday is their last day. What leaves with them?                                  |
| Our agents collaborate seamlessly.                | Your team knows why Saturday matters. The supplier knows who answers the phone.   |
| You always own everything.                        | Copy the note as Markdown. Ask whoever runs the server how the rest is backed up. |
| AI has made the right choice.                     | The hours changed. Do they cover the Saturday rush?                               |
| Experience the future.                            | Download the note.                                                                |

**Voice by context.** The homepage asks a question. Studio says what just happened. Documentation gives a reproducible instruction. The Foundation makes a claim and tells readers how to challenge it. Work says who does what, what it costs and how to leave.

Keep the line “Independent by nature. Connected by choice.” intact. Set the second sentence apart by colour or a line break. Use it once at an opening, not as a recurring sign-off, button or software notification.

## 04 / What counts as proof

**An example is most useful when a reader can see its limits.** Label fictional inputs before the payoff. Attribute quotes to the speaker. Keep a person’s next step outside quotation marks. Explain when a human carried the message.

The handover is a worked example. The people, suppliers and documents are fictional. The Team Brain was given a note. The Board Brain played the supplier using a question and two sample notices. People relayed the messages. The two replies are alternatives, not a history of one supplier. Neither reply made a purchase decision.

- **In use:** show the original. [Rizom’s writing index](https://rizom.ai/writing) can feature work that remains on its author’s Brain.
- **Available:** explain the conditions. Configured Brains can exchange signed questions. The handover is not a recording of an autonomous exchange or a test of access controls.
- **Research:** state what would count as evidence. Two groups independently retaining an agreement for six months is a research question, not a customer result.
- **Ownership:** distinguish readable files, backups, hosting and model processing. Never promise that cloud requests stay on a local server.

Verify rights against the [public repository](https://github.com/rizom-ai/brains) and governance against the [Foundation](https://rizom.ai/foundation). Never cite private drafts as policy. Collapsed text, alt text, screenshots and their metadata are all public when shipped.

## 05 / The open joint

![Rizom wordmark, positive](../../shared/brand-rizom/assets/wordmark.svg)

**Two independent forms. Enough room to connect.** The opening is as important as the stroke. Keep the opposing square terminals, the offset and the air between them. Never close the gap to make a chain.

- **Signature.** Use the outlined lowercase wordmark, not a typed approximation. The square dot and rounded counters are drawn into the master. Do not re-kern, stretch or add an outline.
- **Symbol.** Use the two-ink mark for Studio and compact identifiers. Use the inverse on carbon. For a single ink, use the monochrome master. A standalone image does not inherit the page’s `currentColor`.
- **Space.** Keep at least one symbol stroke of clear space outside the artwork. Keep the navigation mark upright. Crops and rotation belong to large editorial artwork, not the signature.
- **Size.** Use the dedicated favicon at 16 and 32 pixels. Prefer the symbol when the wordmark would be illegible. Inspect the actual rendered size rather than scaling a screenshot.
- **Access.** Name a linked logo once. A second appearance variant is decorative. In Studio the link identifies the active Brain, not just the software vendor.

Use the [master sheet](rizom-brand-system.html) to check positive, inverse, mono, browser and social applications. Never export a screenshot of that sheet as the logo.

## 06 / Colour is a job

**Chalk is the page. Carbon is the writing. Vermilion carries the action. Acid marks what deserves a second look.**

| Pigment   | Value     | Use                                                                   |
| --------- | --------- | --------------------------------------------------------------------- |
| Chalk     | `#f5f3eb` | Light canvas, inverse lettering.                                      |
| Carbon    | `#20231f` | Text, dark canvas and line work.                                      |
| Vermilion | `#ef4627` | Illustration, movement and the second stroke.                         |
| Acid      | `#daed73` | A selected passage, an active choice or a deliberate change of scale. |

**Use readable inks.** The interface accent is `#b52f16` on light surfaces and `#ff896d` on dark ones. Set carbon on acid. If small text is unavoidable on a vermilion field, use graphic ink `#141711`, not ordinary carbon or white. Never use acid on chalk for text.

**Use roles, not hex values, in products.** Choose `--color-accent-text` for a link, `--color-on-accent` for a button label and `--rizom-on-highlight` for a selection. Error, warning and success belong to the shared status system. A red line is not an error message.

Aim for 4.5:1 for ordinary text and 3:1 for large type and meaningful control boundaries. Check hover, keyboard focus, muted text and both themes. An active choice also needs a label, shape or explicit state.

## 07 / Type and space

**Bricolage Grotesque** gives the question a human voice. Use 600 for headlines. In a story column, start around 1.02 line height and −0.023em tracking. The tighter display setting in the kit is for very short, large specimens. Never tighten body text to fit a layout.

**Source Sans 3** carries explanations, instructions and controls. Start at 18–19px with 1.5–1.75 line height for sustained reading. Keep a comfortable 60–70 characters to a line. Studio can be denser: preserve the document’s hierarchy and the room to edit it.

**IBM Plex Mono** identifies a chapter, a source, a date or a command. Use 400–500. Short labels can be tracked; code never is. Avoid paragraphs of capitals. Let the browser scroll long commands inside a focusable region.

**Composition.** Give the reader one strong entry point. Place an illustration beside the argument, not behind it. Align rules, text and controls to a small number of edges. Separate related entries with space and thin rules before reaching for a box. Controls use a small 3px radius and aim for a 44px target.

Keep usable system fallbacks. Font loading is an explicit decision for each surface. A type choice does not grant permission for a third-party request.

## 08 / Drawing and movement

**Draw the relationship that changes.** A document unfolds into a passage. The passage appears in an answer. Two separate archives exchange a question. The joint returns to the files that remain with their owner.

The [pictograms](../../shared/brand-rizom/src/glyphs.ts) use a 24-unit square, 2.25-unit strokes, open forms, flat ends and two paths. Ink describes the object. Signal identifies its active part. Check the silhouette in one ink. Use the same geometry in a list, a network and a larger scene. A product logo is not a generic “AI” badge.

**Motion has a subject.** Move a known object between states. Reverse the same path for a reply. Close both boundaries when no connection is active. An unattended inbox and a person answering must look different without colour. Keep the Foundation out of the centre of its network.

Use the 180ms interaction token for small changes. A story transition may take longer so the reader can track the object. Do not hijack scrolling, fade unread text or delay a control until animation ends. Reduced motion should show the same end state immediately, including direction and ownership.

On the homepage, animate the sources becoming a draft and the messages crossing between Brains. Give Studio the full reading space. On the Foundation page, keep the group in view until the governance argument is complete, then let the drawing leave. The words must still work alone.

## 09 / Applying the identity

**Homepage.** Begin with a question in one person’s files. Follow the agreed note into the team and the question out to another Brain. The opening action begins the story; getting started goes straight to a usable worksheet. Offer setup as a choice.

**Studio.** The work is more important than the brand. Reserve the symbol for the chrome, the open corners for the writing surface and acid for the current location or editor mode. Retain the Brain’s name, status, permissions and visible focus. Never style a draft as published or a suggestion as saved.

**Foundation.** Give the reader an argument, a source and a way to examine the claim. A group of equal marks tells the story of members; the shared foundation sits underneath. Use the body face for essays. Keep the ledger of goals readable without a diagram.

**Documentation.** Treat the index like a handbook. Make the active page obvious, show code on a quiet ground, underline prose links and land anchors below the fixed bar. A command needs prerequisites and an observable result.

**Work.** Start with the people carrying the load. Distinguish a team, a hub and a public body. Explain the engagement before asking for contact. The address, operator and commercial terms must be unambiguous.

**Outside the site.** On a cover or social card, use one proposition, one signature and one relationship. On a workshop sheet, leave room for someone else’s writing. On a monochrome printout, the message must survive without the highlight.

## 10 / Release review

**Before approval, ask a reader to do four things.** Explain what a Brain is. Point out what stayed private. Tell a demonstrated feature from a research goal. Take a useful next step without asking the presenter for help.

1. **Editorial.** Check names, sources, rights, dates and claims. Remove private records from all rendered states. Verify screenshots against a built product with safe example data.
2. **Visual.** Compare masters, themes, system fallbacks, phone and wide layouts. Review the letterforms for distinctiveness and complete trademark review before launch.
3. **Interaction.** Try keyboard only, reduced motion, deep links, zoom and a slow connection. Read at 320px. Test downloads, form destinations and the non-scripted explanation. Do not submit a live form as a visual check.
4. **Delivery.** Verify self-hosted fonts and network policy, check asset sizes, generate and inspect raster social previews where required. Test the actual running application, not just a layout study.
5. **Authority.** The Brain owns copy and images. The site owns composition. Shared masters and semantic tokens live in the brand kit. Updating one does not publish the others. Approve content transfer, deployed preview and production independently.

The measure of success is not how often the mark appears. It is whether someone can tell what is theirs, what they can share and what they can do next.
