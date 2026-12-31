---
title: Moving in as a writer
slug: writer
order: 10
section: Use a brain
persona: The writer
for: You have years of essays and a folder of drafts. Some of it is published on platforms you don't own. Most of it never left Google Docs.
summary: Years of essays and drafts
recipe: professional
material:
  - from: Drafts and fragments
    where: Google Docs, Word, a notes app
    becomes: note
    how: Download as Markdown, bring the files in
  - from: Published essays
    where: Substack, Medium, your old blog
    becomes: post
    how: Include the original date and address and check them before confirming
  - from: Essays that belong together
    where: A run you wrote over months
    becomes: series
    how: Ask the brain to group posts into a series
  - from: What you read
    where: Bookmarks, open tabs, sources you cite
    becomes: link
    how: Share the URL in chat; it keeps a summary
---

## Bring your drafts in

Try a draft you’re happy to make public first. Notes are public by default, even if you never publish a post. For an unpublished draft, [check who can read the note](../visibility.md) before uploading, including the chat channel and provider.

In Google Docs, choose **File → Download → Markdown** for each draft you want to keep.

Upload the files in the brain's own chat, in Studio or on Discord, Slack or Matrix, and ask the brain to keep them as notes. It lists every file with the title it will get and asks you once to confirm before it saves them. From Claude or ChatGPT, connected under **AI tools** in your Studio account, paste a draft's text into the conversation instead: they pass the brain text, not files.

They arrive as **notes**, titled from their first top-level `#` heading, or from the file name when there is none. Unfinished, half-titled, contradictory: bring it anyway. Notes are what the brain reads from when it writes and answers.

Exact steps: [Content management](../content-management.md), [Interface setup](../interface-setup.md).

## Bring what you published

Save each published essay as a Markdown file and upload them in the brain's chat, several in one message if you like. Tell the brain when and where each first appeared. It lists every essay with its title and asks you once to confirm.

Check the proposed status, original date and canonical URL before confirming. Only import as a **published post** if you have the right to republish. A canonical link points to the original; it doesn't guarantee how a search engine will rank it.

Exact steps: [Content management](../content-management.md), [Entity types](../entity-types-reference.md).

## Say how you sound

The **style guide** says how you write: a summary of your voice, its traits, words to prefer and avoid, and guidance in your own words. It governs everything the brain drafts for you: posts, excerpts, newsletter introductions, LinkedIn drafts. Edit it in Studio under **Brain → Identity → Style Guide**, or ask the brain in chat to update it.

Write it the way you would brief an editor. The brain drafts from the style guide's own text and does not open essays it names, so paste a passage or two from essays you are proud of into it to give it examples as well as rules.

Exact steps: [Studio](../studio.md#brain), [Entity types](../entity-types-reference.md).

## Turn a draft into a post

Ask for it by name: _"Turn my note On slowness into a draft post."_ The brain keeps your text, adds the title, excerpt and slug a post needs, and leaves it as a **draft**.

Open it in Studio, check the audience and fill in the author and excerpt. Leave it as a draft while editing. Queueing can publish it on the next run, possibly immediately. For a specific time, use **Schedule or queue → Schedule** instead.

Exact steps: [Content management](../content-management.md), [Studio](../studio.md#publish).

## Publish

**Publishing a post and publishing a website are separate.** For a public post that's ready now, an admin can choose **Publish now → This Brain** and confirm. If you scheduled it or imported an already published essay, check its status first.

On a saved, published post, choose **Open Site** or go to **Publishing → Site**. Review the preview when available. If the live site needs updating, an admin chooses **Publish site** and confirms. Wait for the build to finish, then open the live URL signed out. Check the text, date and original link.

Exact steps: [My post isn't live](../troubleshooting.md#post-not-live), [Publishing and schedules](../studio.md#publish).

## A week later

Ask what you've already written about a subject. Open the links it returns and compare the quotes with your essays. If it missed one, [check the saved text and its audience](../troubleshooting.md#wrong-answer). With the relevant integrations set up, try one of these next:

- **Answers from your work:** what you wrote on a subject, citing the posts it draws on.
- **Drafts from your notes** when you ask for a post on something you have written around.
- **Assembles a newsletter issue** from what you published this month.
- **Drafts a LinkedIn post** for a new essay, for you to edit and send.

Exact steps: [Feature overview](../feature-overview.md).
