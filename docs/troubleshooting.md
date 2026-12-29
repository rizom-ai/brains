# Troubleshooting

Start with what you expected to happen. Keep your original text or files while you investigate. If you need help, share the time, the step and the error, not private content, setup links or credentials.

## <a name="post-not-live"></a>Publish site: why isn't my post live?

A post can be published **in the Brain** while the website still shows an older build. Don't create a second post.

1. **Check the entry.** Open **Library → Posts**. Save edits. A post needs an author and excerpt before publication. Only publish if the material is meant to be Public. Check the status, not just the audience.
2. **Check the destination.** A scheduled or queued post isn't necessarily published. In **Publish → Publishing**, check its time, destination and any failure. For immediate publication in the Brain, an authorized admin can choose **Publish now → This Brain** and review the confirmation. Don't repeat this if already published.
3. **Check the site.** On a saved, published post, choose **Open Site** if available, or open **Publish → Site**. This opens the workspace; it does not publish. No Site? Ask the operator whether this Brain has a website and whether your role can open it.
4. **Review before going live.** If preview is available, choose **Build preview**, check the result in **Builds** and open the preview. A preview can include drafts. Confirm the site has a route for the post and check the intended URL.
5. **Check production.** If the live site needs updating, an admin chooses **Publish site** and confirms. This updates the site, not just one post. Wait for a successful production build, then open the live URL signed out. Verify the title and a distinctive sentence.

Still missing? Compare preview and live addresses, the latest build time and any errors. A custom site may not list every post. Ask the site owner to check the route before changing permissions. See [publishing and schedules](./studio.md#publish).

## <a name="wrong-answer"></a>An answer is wrong or a source is missing

1. Open the cited entry. Does it actually say that? Look at the date and whether a later decision replaced it. If there is no source, treat the answer as unverified.
2. Check the original in Library using the same account. Verify the correct Brain, saved text, status and [audience](./visibility.md). Guest Ask and signed-in Chat do not see the same material. Don't make a private note public to help retrieval.
3. If you uploaded a PDF, did you keep the file or extract its text? A stored original alone isn't searchable prose. [Import an allowed extract as a note](./content-management.md#chat-uploads) if needed. Ask an admin to check Content sync and indexing if recent edits are missing.
4. Try a narrow question: “In the Saturday support note, quote the condition for reconsidering and link to the note.” Compare the quote with the source. If the source is wrong, correct it with permission. If it's right and the answer is wrong, keep the source and report the discrepancy.

## <a name="sync-conflict"></a>Sync conflict or missing edit

Keep a separate copy of your draft outside the synced folder. Reopen the entry in Studio. A saved entry and a successful file export are different things. Check the editor's conflict notice or ask an admin to open **Home → Inbox** and **Brain → Content sync**. Compare both versions before applying one; merge any text you need to keep. Verify the reopened entry and the exported file. See [edit conflicts](./content-management.md#edit-conflicts).

## <a name="old-site"></a>Git has the change but the site still shows old text

A successful build can use an older entry if the file import hasn't finished. Check the same sentence in three places:

1. **Repository:** check the file on the branch the Brain follows. Note the commit and the time. Don't edit a generated file to force a refresh.
2. **Studio:** reopen the entry in Library. If it still has the old sentence, ask an admin to check **Brain → Content sync** for pending work, conflicts or import errors. Check the repository and direction before using **Sync now**: sync can also send local changes back. Wait until the saved entry actually contains the change.
3. **Site:** check the most recent build for the right environment in **Publish → Site → Builds**. Review a fresh preview where available. If the production build predates the imported change, an admin can publish the reviewed site. Check the exact live address signed out. If the entry is current and the page isn't, compare the route, build output and cache with the operator before retrying.

## <a name="guest-ask"></a>Visitors can't ask questions

**Admin:** check [guest access and spending](./interface-setup.md#switching-guest-chat-on) before changing a limit. The page can load when the Brain cannot answer. Check the configured host, any operator block, budget status and whether indexing has finished. Do not raise a limit just to test the page.

## <a name="missing-controls"></a>A button or workspace is missing

Check your role under **Account**, then the [Studio sections](./studio.md#the-five-sections). Some actions require an admin; others depend on installed features or the running version. If you only see Account or cannot sign in, see [sign-in and access recovery](./access.md).
