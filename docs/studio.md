# Studio

Studio is the brain's signed-in workspace in the browser. It is where you read and edit the brain's content, triage what needs you, publish, chat with the brain and manage its settings and people. It is part of the `web` bundle and is served at `/studio` (Chat at `/chat`).

This page describes what Studio shows. For how content is stored and synced, see [Content Management](./content-management.md).

**Looking for a particular task?** [Get back into your account](./access.md) · [Check a note's audience](./visibility.md#check-a-note) · [Fix a missing post](./troubleshooting.md#post-not-live) · [Connect an assistant](#connect-an-assistant) · [Remove team access](./access.md#leaving)

## <a name="signing-in-and-roles"></a>Signing in and roles

Studio has no passwords. People sign in at `/login` with a passkey:

- The first Admin registers a passkey through the one-time `/setup` link a new brain prints on first boot (see [Interface Setup](./interface-setup.md#http-mcp)).
- Everyone else is invited from **Settings → People → Invitations** and opens the invitation link. There they register a passkey, or use a brain they already have: they approve on that brain, and sign in here through it from then on.

Any signed-in person can open Studio, but what they see depends on their role:

| Role    | What Studio shows                                                                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public  | **Library**, read-only: items shared with you and the brain’s published public content. **Account**: profile, sign-in, sessions and linked identities.                           |
| Trusted | Home, Work, Library, Publishing, Chat and Brain, with the pages Trusted people may use, and Account under Settings. Entries are shown at Trusted visibility (public and shared). |
| Admin   | Everything, including restricted entries and the Admin-only pages: Inbox, Visitor questions, Traffic, Sync and People.                                                           |

On a personal brain the owner is also the **Anchor**, the person the brain speaks for. A few pages, such as **LinkedIn profile** under Settings → Connections, appear only to the Anchor.

### Shared with me

An Admin can open any saved content record, such as a note, post, task, opportunity, image, PDF or EPUB, choose **Share** and give an active account read access. An invitation alone does not share anything. **Share** also offers the groups an Admin has set up under **People → Groups**: sharing with a group gives read access to everyone in it, including people added to the group later, and removing someone from the group ends it for them. The entry's file names the group, so it stays shared with it after a rename, an edit outside Studio or a rebuild; [an Admin can also name groups in the files themselves](./visibility.md#groups). Sharing with one person is not in the file, and ends when the entry is renamed or edited outside Studio. Open **Library → Shared with me** to read and search items shared with you or with a group you are in. They open read-only and formatted, and do not become editable or appear on other shelves just because someone shared them.

A note can also be written for a group. When you are in a group, a new entry's **Access** offers **Group** before the level: choose your group, and only its members read the entry. Everyone in the group with a Trusted or Admin account can edit it: it is in their Library, search, Home and collections like any other entry, and is listed under **Shared with me** with **Edit**. Suggestions for its fields and text work on it too. Ask beside the entry, comments and language versions need an Admin. So does changing the title or description of an image or document kept for the group. Leaving the group ends your access to it.

A group can have guests, such as an advisor or a partner: people in it with a Public account. They read the group's entries under **Shared with me**, and when they ask the brain [over MCP or in a direct message](./interface-setup.md), beside what is public. They do not see what is **Shared**. The rest of Studio and the [drive](./drive-and-obsidian.md) need a Trusted account.

To let more people read a group's entry, a member who may edit it chooses **Shared** instead of the group under **Access** and saves. Everyone invited in then reads it, and the group goes on working on it. This waits for **Save**: only an Admin can move it back, give it to another group or take it from this one.

Making an entry **Public** is publishing it. It takes the right to publish that kind of entry, which Admins have unless the brain says otherwise and which a brain can [give to a group](../packages/brain-cli/docs/brain-yaml-reference.md#groupactions). Without it, **Public** is not among the choices and a new entry starts at **Shared**, unless its type starts narrower, as [an event](./calendar.md#events) does: ask an Admin to set its visibility to Public. A group's entry made public is no longer kept for the group. You can still edit an entry that is public already.

A Public account’s Library also lists the brain’s published public content by type, read-only. Drafts and records that are not public never appear there.

If you already have Chat access and the brain supports encrypted conversations, choose **Private chat** here to ask about up to four items at a time. The brain’s AI provider receives your question, selected text and up to eight prior exchanges. Leave items unchecked to ask a follow-up. Choose **Text summary** for a downloadable answer. These exchanges stay separate from regular Chat. When access ends, replies and summaries based on the item disappear, including follow-ups. Copies already downloaded stay on your device.

## Install Studio as an app

Open `/studio` in your browser and sign in. On desktop or Android, open **Account → Apps & devices** and select **Install** if your browser offers it. On iPhone or iPad, open Studio in Safari and choose **Share → Add to Home Screen**.

Studio opens in its own window and uses the same passkey sign-in. It needs a connection to read or edit content. If the brain is unreachable, reconnect and select **Try again**.

### Notifications on this device

In **Account → Notifications**, select **Turn on** and allow notifications in your browser. On iPhone or iPad, open Studio from the Home Screen first. The control appears only when the browser and the brain support notifications.

When reminders are **On**, select **Send test notification** and go to your Home Screen. Studio waits five seconds before sending only to this device. Check for the notification and, where supported, the badge on the app icon. Tap the test to return to Notifications. Acceptance by the push service doesn’t confirm the alert appeared. The test creates no Inbox item or approval request.

You can get reminders for your own Chat approval requests. Admins also get reminders for new Inbox items. The first Inbox reminder covers the next ten minutes of arrivals on that device. Studio doesn’t send a catch-up alert when the ten minutes end. Chat approval requests don’t wait for this window. You also get a reminder when an analysis you scheduled in a room is ready.

On supported devices, a **1** on the Studio icon means at least one reminder arrived since your last visit. It isn’t an unread count. Some devices show a dot instead. The badge clears when you return to Studio, without marking anything done. The preview hides the details. Tap it to open Chat or Inbox and review the request. Tapping never approves anything.

Notifications stay on in this browser for up to a year, even when your session expires. You still need to sign in to see the details. Select **Turn off** or sign out to stop them. To disconnect a different browser, go to **Account → Security** and select **End** beside it, even if it’s listed as notifications only.

## <a name="the-sections"></a>The sections

Studio's sidebar has seven sections, always in the same order: **Home**, **Work**, **Library**, **Publishing**, **Chat**, **Brain** and, at the foot, **Settings**. A section appears only when there is something in it for you. The number beside a section totals the items waiting on its pages. It stays visible when you select that section.

- **A section's name opens its own page.** Work shows what is due and what moved, Library the newest entries, Publishing what is on its way out and what went out. Brain shows what it learned lately, such as decisions and topics, and the gaps its latest assessment sees. Settings shows what needs attention: an invitation nobody accepted yet, or a connection that stopped working. Each lists the section's pages, with how they stand. Where nothing is due or waiting, the page offers a way to start, such as **New task** or **New post**.
- **The arrow beside a name lists the pages in the section** without leaving the page you are on.
- **The path at the top** says where you are, such as Publishing → Site. Choose a step to go back to it.
- **Tabs under the path** are pages about the same thing. Identity, for example, has the profile, the character and the style guide.
- **•••** beside the path holds the settings of the page you are on.

Every page has one place and one name, in the sidebar, in the path and in search. Use the sidebar icon beside the path to fold the sidebar to its icons. It also folds while an entry is open.

On a phone or tablet, tap **☰** to open the same menu over the page. A dot on it means something waits for you on another page. The menu then starts with **Waiting for you**: each page where something waits, with its section and how much. Tap one to open it. Tap beside the menu, or go Back, to close it. While you edit an entry on a phone, the back button takes its place.

The phone header fits on one row. Tap the magnifying glass to search. On Home, **New chat** opens a blank Chat composer. Elsewhere, **Ask** opens Chat or lets you ask about the current entry. In a Library collection, **+** starts an entry. In an editor or conversation, **•••** opens more actions, including **Search and commands** and **Account**.

**Account** is under Settings, and opens from your initial in the header too.

### Search

On a phone, tap Search to open a full-screen list. Choose **Entries**, **Pages** or **Actions** to narrow it without retyping, or **All** to include Chat. **Entries** shows recent work before you type. Recent remembers only entry locations in your signed-in tab. Studio checks access again before showing titles and clears the list when you sign out. Turn the phone sideways and the filters become one selector beside your query. Tap the current filter to change it. Results scroll below the search field, and turning your phone keeps your query, filter and selection. Clear the text to start again, or tap **Retry** after a failed lookup. Cancel or go Back to return to your work.

Press ⌘K (Ctrl+K) to search. In Writing, the same shortcut links selected words instead. Press Escape to close Search and return to the field or button you were using. Type a page, collection or entry title and press Enter to open the highlighted match. Search **Settings** to browse the settings available to you, or try **Passkeys** for Account, **Members** for People, **Budget** for Spending and **Automation** for Capabilities. Admins can also search for a provider or automation by name: for example, **OpenAI** leads to Models and **Discord** to Connections when available. Use the arrow keys to choose another result or select **Ask your brain** to take the text to Chat as a draft.

### <a name="home"></a>Home

Home is the page Studio opens on (Trusted and Admin). It shows what needs you and gives you a place to write. As you type, Home says who can read the note. The save button names the audience, for example **Save shared note**.

If Chat is available, choose **Ask in Chat** or press Ctrl/⌘+Enter to review a copy of your text in **Message**. Chat can sync this draft to your account before you send it. Press Enter in **Message** or choose **Send** to ask the assistant. Shift+Enter adds a new line.

**New chat** in the header starts blank and leaves your Home text in place. Use **Resume draft** to return to an earlier unsent Chat draft.

On an empty Home, **Try a note** puts an example in the box. Check the audience before saving. With Chat available, **Try a question** offers a question about that note. **Dismiss** hides the examples in this browser.

On phones, tap an item under **Needs you** to open it. To change who can read a note, tap the audience beside Save. The menu explains each option.

While you move around Studio, this tab keeps your Home text and audience, unfinished notes on tasks and one **New task** draft. Reloading or closing the tab clears these drafts.

If you leave Home while saving, return to see **Saving…**, a link to the saved note or an error. You can keep writing while you wait. If the save couldn’t be confirmed, check **Notes** before trying again.

Check the audience before saving. On Team brains, a fresh Home tab and new Library notes start at **Shared**. Other Studio setups start at **Public** unless configured otherwise. Home keeps your selection for the next note in this tab. **Public** includes public callers. **Shared** includes trusted users and admins. [Trusted Brains](./connect-brains.md) can also read eligible Shared entries. **Restricted** is for admins only. You can only select levels you can read, and **Public** only where you may publish. Enter and Shift+Enter both start a new line. Use the save button to create the note. [File sync and backups](./guides/self-hosting.md#back-up-and-recover-a-local-brain) are separate from saving in Studio.

Below that are three bands:

- **Needs you** lists what waits, each item with its next action, such as **Open inbox** or **Review invitations**. If Tasks is installed, **See my tasks** opens your list in due order when you have overdue, due-today or blocked tasks. These appear as one summary, even if a task is both blocked and overdue. A Spending warning tells you if guest AI has reached a daily or monthly limit. A guest budget is optional. You don’t need one to write notes or use your own chat.
- **Resume unfinished work** shows up to four recent edits kept for your account in this browser for up to a week. Open one and choose **Restore** to bring back your edits, or **Discard** to forget them. Studio checks access before showing saved titles, skips unavailable entries and looks for older edits to fill the list. It does not show the text you were editing.
- **Continue** brings back recent drafts and Chat conversations. If a refresh temporarily fails, Studio labels the earlier conversations and checks again. The Home tab counts each **Needs you** summary once, including the Inbox summary. That one says what is in it, such as how many blocked tasks. What your Inbox holds has no line of its own beside it. If you have no Inbox, blocked tasks are listed by themselves.
- **Recently published** lists what went out.

The brain's health is one line at the bottom, linking to Activity.

Admins also find the **Inbox** here: see [The Inbox](#the-inbox).

Pages in Home:

- **Comments** (Trusted, from `comments`): every open comment thread on an entry you can read, last said first, with the entry, the passage and what was last said; a row opens the entry at that thread and marks its passage if the words are still there. What others said since you last opened the page is marked **New** and counted beside the page's name. What the brain suggests to you from a conversation is marked **Suggested** and counted until you add or dismiss it at the entry. Home lists a suggestion, and an answer in a thread you take part in, under **Needs you**.
- **Activity** (Trusted): what happened over the last week. Repeated saves of one entry read once, and a run of the same change reads as one line. It names only entries your role can read, as they are now. What a background job reported is shown to Admins; others see which job ran and how it ended.

### <a name="work"></a>Work

Work opens on what is due in the next two weeks, with anything overdue first, and on what moved lately. Its pages show everything, across projects. To stay within one project, open its overview and choose a view there.

- **Tasks** (Trusted, with the `action-board` add-on): what has to be done and who does it, on one page. **Board** shows them in columns, by where they stand, and **List** shows them one under the other. You can move a task in both. Each column says how many tasks it holds. A column that shows only some of them ends in a link to the rest. **List** also finds a task by its words, shows one status, dropped tasks included, and puts the tasks due first on top. Reopen a dropped or finished task from there. Select **Assigned to me** to see your own tasks or **Everyone** to return to all of them; the counts follow. The next step of an opportunity you pursue stands under **To do** as well, with the opportunity's name, for whoever may read that opportunity. Choose it to open the opportunity, where you mark it done. It has no assignee, so **Assigned to me** leaves it out. If a teammate has already moved a task, Studio shows its new status and keeps the explanation until you dismiss it. Reopen **New task** to resume the title, details, assignee and due date. Adding the task or confirming **Discard draft** clears that draft. On phones, tap a column name to see just those tasks, or **All** to see every column. Tap a task to add a note, or use **Move** to change its status without dragging. A task opens beside the list: **Edit text** changes its title and text right there, and the buttons under it move it. If you leave an unfinished edit, **Keep editing** returns you to the field you were editing. **Discard and continue** leaves without saving. Only **Save** submits the edit. Wait for it to finish before leaving. If the reply is lost, Studio checks the saved words without sending them again. If Studio can’t confirm **Add note**, check the task’s Notes. Clear the field if the note is there. **Ask** answers about all of them, or changes several tasks at once. See [One page for you, others and the brain](#one-page).
  - Open a saved Public or Shared note and choose **More document actions → Create task from note**. Review the title, details and task audience, then choose **Add to To do**. The source note stays unchanged. **Open source note** links back to it, subject to access. If you already have a task draft, finish or discard it first. Restricted notes aren't offered, and a Shared note can't become a public task.
- **Projects** (Trusted): the work you carry together, as a **List** or as a **Board** of what is planned, active and completed.
- **Opportunities** (Admin, with the `opportunity` add-on): every opportunity, on one page you can see in three ways. Use **Project** to narrow all three to linked records. In a private **Chat**, ask “Show our opportunities” to open the same page alongside the conversation. On a narrow screen, choose **Open Opportunities**, then **Back to Chat**. Change a filter yourself and the next question uses that selection. **Close page** keeps the conversation and its draft. The open view belongs to this tab; after a reload, close an unavailable view and ask again. In **Ask** beside the page or in the same Chat, try “Only River Voices”, “Show those as a board” or “Show the list, due first”. A question alone does not change the page. If you are typing there, or changed the page while the brain was answering, it stays as it is and you get a link to the view. **Agenda** is what to do about the open ones. **Board** shows the open ones in columns, by where they stand. **List** shows all of them, won, lost and passed ones included: find one by its words, show one status, or put the first due on top. One marked **Needs correcting** has a fault in it, such as a date that is none: open it to correct it. You can move an opportunity in all three. On the Board you can drag it to another column, unless the move asks something first, such as the date you sent it. In the Agenda, **Act now** lists missed deadlines, deadlines within 14 days and overdue decisions, each led by its next step; **Next steps** lists what you are pursuing, soonest deadline first, and **Done…** asks what comes next; **Decide** lists the leads to judge, newest first, with **Go for it**, **Pass…** (which asks why) and **Start triage**, a walk through them one at a time that goes on to the next once you decide; **Waiting on others** lists submissions, earliest decision first, flagging those with no decision date. A side overview counts records per status, sums what is in play per currency, notes records without an amount or deadline and lists the latest reasons for passing. A lens narrows all three to investments, grants and calls, or partners and clients. Select an opportunity to open it beside what you were looking at, with its text to edit, the suggested call, its facts and every move open to it. **Close** brings the overview back. See [One page for you, others and the brain](#one-page).
- **Calendar** (Trusted, with the `calendar` add-on): everything that has a day, on one page: events, and the deadlines of tasks, opportunities, milestones and assignments. See it as a **Month** or a **List**, with everything, only events or only deadlines. Choose an event to open it beside the month, or a deadline to open its entry. Use Back to return to the day you picked. See [One page for you, others and the brain](#one-page). You see the deadlines of entries you may read. Admins add events, and under **Setup** follow other calendars, connect Google Calendar and find the addresses other calendars subscribe to. See [Calendar](./calendar.md).

### <a name="library"></a>Library

A plugin can give its own type of entry more ways to browse it in the Library: by status on a **Board**, by date on a **Calendar** or a **Timeline**, and by place on a **Map**. All use the same folder, search, filters, order and project, and none changes a record. They show up to 100 entries at a time. On phones, Back returns to the Board column you chose in that tab. A Calendar lists entries without a date below the month, and a Map lists those without coordinates beside it. Locations are never sent to an external service.

On such a type, choose **Ask in Chat** to open a private conversation about this selection without replacing your current Chat draft. Ask “Show those on a calendar” or choose a view, then **Open in Library** to return with the same filters and project. The brain receives current totals and available views, not a pasted list. Opening the conversation sends no message. A private selection conversation cannot be shared. Studio keeps the last 20 encrypted selection references for up to 24 hours of use and checks access again on each turn. If a selection expires or access changes, start from Library again.

Tasks and opportunities have no separate list in the Library: their pages, [Tasks and Opportunities](#work), are their lists too, and an older link to a list leads there.

Open **Knowledge** on a project to see its opportunities and other entries, or choose a **Project** in the Library. The selection follows the project's exact grouping value, not its title. Two projects with the same title show their different values in the picker. Only entries you can already read appear. Choose **All projects** to remove the project filter, including entries with no project.

A project's **Tasks** is the same page as the one in Work, with only that project's tasks. The project's name and tabs stay above it. Open a task and use your browser's Back button to return to where you were. If the project is no longer available, Studio won't silently show all entries instead.

A new task you start on a project stays in that project's form while you move around the signed-in app. Reopen **New task** to continue. The draft is held in memory, not saved across a reload. If the connection drops during submission, check **Tasks** for it before trying again. Studio does not submit it again for you.

Library opens on everything you write and collect, newest first. Choose a type above the list to open that type's own list, or **Show older entries** to go further back.

**New** in a type's list starts an entry of that type. Where a type keeps something under headings, such as a guide, a playbook or a case study, the writing opens with those headings. A type has no **New** when its form cannot make an entry: the brain makes it itself, such as a captured link or a message in your Inbox, or another page does, such as **Tasks** or **Network**.

Under it, the menu lists Notes and up to six more types you have entries of, always in the same order, then **Images**, **Documents** and **Groups**. **All types** has every kind of entry the brain can keep, the empty ones too, so you can start the first one there. **Shared with me** comes first when there is something in it. The words of your website's pages are under Publishing → Site → •••, and decisions and insights under Brain → Memory → •••. Only destinations available to your account on this brain appear.

- Use Back to return to your place in a list. If you have unsaved changes, **Keep editing** returns the keyboard to the field you were editing. When you reopen the same saved version of a document in this tab, Studio remembers your reading position and cursor without opening the keyboard.
- Search within a collection by title or content. Use **Filters** on a phone to change visibility or sort order. In a flat list, the count and page controls sit together. **Compact** hides excerpts and covers where available.
- A series or topic shows how many members you can read. Open it to see the most recently updated entries first. For more than 50 members, use **Next** and **Previous** below the list. If the list fails to load, choose **Retry**.
- **Images** is a grid of the brain's images, each marked when it has no alt text. Opening one shows its title and alt text to edit and the entries that use it. Images can be uploaded there.
- **Groups** appear when the brain defines groupings (on **Groups**, under **•••**). Each group lists its values and the entries that carry each one, across types.
- **••• → Import from LinkedIn** (Anchor only, with the `linkedin-import` add-on) fills the Anchor profile from LinkedIn; see [Publishing Integrations](./publishing-integrations.md#linkedin-profile-import).

Opening an entry shows it as a document with its properties beside it:

- Edit a document's title in its heading. On a phone, tap the title in the top bar to edit it. A blank title or one that needs correcting stays visible below the bar. A new entry's file is named after its title, shown as "Saves as …" with a **Change** link.
- Choose **Link** to find another entry or paste a web address. Selected words become the label, not a search. Type what to look for. Changing the search removes the previous choices immediately. Tap a rendered link, press Enter on it or Ctrl/⌘-click to open it. Edit the line to change the link.
- A new image is saved separately, even before you save the writing. It uses the narrower of the saved and selected audiences. Changing the entry later does not change the image. If the entry is for a group, choose an existing image its members can read instead. Reusing an image never changes its audience.
- The writing view formats your Markdown as you work. On a phone, **Markdown** sits beside the word count in the bottom bar. While typing, tap **M↓** in the formatting bar instead. Ctrl/⌘+/ switches to the Markdown source and back. Properties fold away with Ctrl/⌘+\ and `?` lists the editor's shortcuts.
- A fenced `mermaid` block is drawn as a diagram, in the writing view, in records shared with you and in Chat, in Studio's light or dark colors. In the writing view, press the diagram to edit its text. A diagram that has a mistake in it, or that would load something from another site, stays text.
- In a plain note, edit the opening title directly in the writing. When it matches the note's title, Studio shows it only once. The same holds for a note with fields, such as a project or a client, as long as its title field is empty. If the title stands further down in the text, the empty title field shows it in gray; type there to give the note a title of its own. The saved audience stays above the writing; use **Details → Visibility** to change it. A complete YAML header stays in the Markdown file but out of the writing and word count. Switch to Markdown to inspect the full file. Switching views does not rewrite it; saving can reformat YAML and remove YAML comments.
- An entry whose type marks translatable texts, such as a form, has a language switch above its fields: **Original**, each language it has a version in, and **Add language**. In a language, each text shows its original over a box for its translation, fields that are not translated are hidden, and lists cannot be reordered, added to or emptied. The switch counts the texts not yet translated. A save writes each changed language version as the file next to the entry (`form/brand-test.zh-TW.yaml`) and deletes a version left with no text; a version the brain refuses is named under the switch, with why. Versions are reached only from their entry, never listed on their own. An item added to a list whose items translations are matched by gets an id of its own, such as `step-3`. Site Info keeps its section blurbs in the body of its file; Studio edits them as fields and writes them back there.
- Ctrl/⌘+S saves. If you keep typing during a save, the new edits stay in the editor for the next save. If the reply is lost, Studio checks that save without sending it again. **Save not confirmed** means you should check Library before trying again. Autosave pauses while the result is uncertain.
- When browser storage is available, Studio keeps unsaved edits for a week, per person and entry, without credential fields. It takes local copies during continuous typing and when you switch away. A sudden crash can still lose the last few keystrokes. Tabs keep separate copies. After a reload, use **Next copy** if there is more than one, then **Restore** or **Discard** the selected copy. These copies stay in this browser. If you lose access, Studio closes the entry and only offers recovery when you can read it again.
- If a field prevents saving, choose **Review field** or **Review first field** to go to it. Your edits stay in the editor.
- If the saved entry changed since your browser kept a draft, **Restore** brings your copy back with autosave paused. Use **Compare changes** to review both versions. **Replace my draft with latest…** asks you to confirm and checks the saved version again. Your draft stays in this browser for you to **Restore** or **Discard**. If the browser cannot keep a copy, Studio warns you and asks again before discarding it.
- If someone else saves while you are reading, the editor follows the update and keeps your cursor or selection in unchanged passages. **Undo** and **Redo** skip your edits to sentences they changed, even if the same wording appears elsewhere in the entry. If you have unsaved edits, Studio keeps your version on screen.
- If someone else saves before you do, Studio records a conflict and lets you keep writing. As you tab through Properties, Studio scrolls each focused field clear of the conflict notice. Admins can also see the conflict in the Inbox. **Keep mine** saves the text in your editor when you confirm, including anything you wrote after the conflict. If the saved version changed again, Studio asks you to compare once more before replacing anything. Either choice removes the conflict from the Inbox.

**Comment on a passage.** Select words in an entry and choose **Comment**, in the small bar beside the selection or at the top of the entry; on a phone it appears beside **Done** in the formatting bar while words are selected. Write what you want to say about those words. The passage is marked in the text and the thread appears beside the entry, where anyone who can read the entry can reply, **Resolve** it, or open it again from **Resolved**. Press a marked passage to see its thread, or a thread's quote to see its passage. Who opened a thread, and an Admin, can remove it. Comments appear for everyone as they are made, without reloading.

Closing Comments keeps an unfinished comment or reply while the entry stays open. **Cancel** discards a new comment. If you type more while a message is being sent, the changed text stays for review. If the confirmation is lost, check the thread first. Sending the unchanged draft again in the same entry reuses the submission, not a second copy.

A thread stays with its words while the entry is edited. When the words are deleted, the thread says they are no longer in the entry: select the words it is about now and choose **Attach to the selected words**. If Comments covers the writing, choose **Select new words** in the thread, select the passage and tap **Use words**. Check the quoted words before attaching. Someone who can read an entry but not edit it comments the same way, on the page as it reads. Comments are never public and are not part of the entry's file. The same threads show in the Obsidian plugin and in Neovim; see [Drive and Obsidian](./drive-and-obsidian.md).

<a name="ask-changes"></a>**Ask the brain.** When Ask or Comments fills the screen, Tab and Shift+Tab stay in the panel. Escape takes you back. With an entry open, say what to change in it: "shorten the first paragraph", "add a line about the weather". The brain changes the open text at once, and **Undo** takes the change out again. It reads what you have not saved yet, and leaves the text alone when you changed it while it was writing. A draft that saves as you type is saved with the change; any other entry waits for **Save**. Ask for ideas and nothing changes: each idea comes with **Apply**. So does anything that holds another brain's words. Select a passage first to talk about that alone. Without the right to edit the entry you can ask about it, and nothing changes.

The brain reads the entry's open comments along with the entry, so you can ask what is still open or have it summarize a thread. Ask it to comment on a passage, reply in a thread, or resolve one, and it does so in your words under your name.

**Suggested from conversations.** When a brain is set to (`captureComments`, off unless turned on), it notices when people say something about a passage of an entry, in the room about that entry or in a channel where they linked to it, and suggests it as a comment. Suggestions stand above the threads, with where it was said and each person's own words; **Comments** at the top of the entry counts them. Press the quote to see the passage. **Add to comments** makes it a thread for everyone who can read the entry; **Dismiss** removes it. Until then it is suggested only to the people of that conversation; like any restricted record, an Admin can also look it up among the brain's records. The Obsidian plugin and Neovim show the same suggestions.

In a collection whose entries can be combined (notes into a refined note), pick rows by their number and choose **Refine**. You need permission to update the originals and create the result. The result stays at least as private as the notes Refine read, even if one is later removed or made public. Refine keeps unchanged originals in Notes as history. If someone edits or recreates a note while Refine is working, it stays current and Refine reports it separately. Existing links still open the originals. Open an original and choose **Open refined note** to read its replacement. The link is omitted if the replacement is more private or unavailable. Search skips superseded entries unless you ask the brain for history.

**Create a post without replacing the note.** If you can create, edit and publish posts, open a saved note and choose **More document actions → Create draft from note**. Review the title, choose the same or a narrower audience, then choose **Create draft**. A Public draft is readable by everyone in the Brain even before publication. An existing post is never overwritten. If Studio can’t confirm the save, check Posts before trying again.

Edit the new post directly, or tell **Ask** what to change in it. **More document actions → Open source note** returns to the original while you have access. Studio keeps that link outside the article. Review the copied text and links before sharing. To change the draft audience, use **Details → Visibility** and explicitly **Save**. Publishing is a separate confirmation.

### <a name="publish"></a>Publishing

Publishing opens on what is on its way out, anything that may have gone out or did not go out first, and on what went out last. Its pages get content out. Which ones appear depends on the bundles and add-ons installed.

**Queue** (Trusted, with `content-pipeline`) shows entries as a **Board** or a **Calendar**. When the queue is empty, choose **Start a draft** if you can create entries, or **View board** to explore the stages and open the calendar.

The board groups entries into **Drafts**, **Queued**, **Scheduled**, **Published** and **Failed**. When deliveries fail, the header shows the count and **Failed** comes first, with the reason and **Retry publication** when available. A refusal by the destination itself shows only that the entry could not be published; the Brain's log has the rest. When a destination never answered, the entry is not failed but **May have gone out**, which comes before everything else. Check the destination first. If it did not go out, choose **Send again…** and confirm: the Brain asks the destination where it can, and sends nothing if the entry went out. Queueing, retrying and publishing are refused for such an entry. Open a card by its title. Only public entries can be published. Changing visibility to Public makes an entry readable by everyone. Don’t change it just to clear a warning.

On a ready draft, choose **Schedule or queue**:

- For a specific time, enter the date and time in your local time zone and choose **Schedule**. Check **Scheduled** or the calendar. **Schedule options** lets you change the time or return the entry to drafts.
- **Queue for next run** (or dragging to **Queued**) allows automatic publication, potentially immediately. Don’t queue first if you need a specific time. Queue positions exclude scheduled entries.

In the editor, **Publish now** asks for confirmation. **This Brain** marks the entry published here. That doesn’t publish the website. If the Brain has a site, choose **Open Site** on the published post to check what’s live. **Publish site** is a separate action. Other destinations use their registered provider. If confirmation fails, choose **Review again** to load the latest saved version without repeating the publication. Check its content and publication status before deciding whether to publish. If you have unsaved changes, close the dialog and resolve them first. The editor won’t publish, queue or retry a version you haven’t seen.

A new entry of a publishable type starts as a draft. Studio asks only for what the entry needs to exist (for a post, its title and body); fields needed to publish are left empty until you fill them. A type can name the fields it needs before it publishes. Posts need an excerpt and an author, and the pipeline refuses to queue or publish a post without them, saying what to add ("Add excerpt and author before publishing."). For types the board handles, the status field in the editor is read-only: the board moves it.

**Site** (Trusted, with `site-builder`) compares the preview with the live site. A failed build appears above the preview with **View diagnostics** and the date of the earlier build still being served, when available. Alongside **Open preview** and **Open live site**, you may see two actions.

- **Build preview** (Admin while the preview requires login, Trusted when it is public) requests a rebuild of the preview site, which includes drafts. Check the latest build in **Builds** before inspecting the result. Locally, preview uses `http://preview.localhost:8080` and the live build uses `http://localhost:8080` (replace `8080` if configured differently).
- **Publish site** (Admin) asks before building a fresh live version from the current eligible public entries. It builds separately from the preview and excludes drafts.

A preview that requires login opens only for admins, so only admins see **Open preview** and **Build preview**, and the agent builds it only for them; the page shows the live site and its builds to everyone else. A public preview is linked, and offered to build, for everyone who opens Site.

Build details, routes and automation follow under **Technical**.

**Traffic** (Admin, with `analytics` and Cloudflare configured) shows the last 7, 30 or 90 days of site traffic; see [Publishing Integrations](./publishing-integrations.md#site-analytics).

### <a name="chat"></a>Chat

Local notes and refined notes listed as applications are **Frozen** while any linked opportunity is Submitted, Won or Lost. You can read them from the library or ask the brain for what was sent. For revisions, make a copy. Links under Sources and links to another brain do not freeze entries.

In **Opportunities**, an Admin can still use **Go for it** to move a watched record to In without a project. **Go for it with a project…** opens a review instead. Ask for a proposal, edit the name, goal and carrier, and choose the exact grouping value. Check the task audience: shared tasks expose their titles and the grouping value to the team, so they start unticked. The opportunity's next step is not proposed again: it shows in the project's Tasks once the project has started, for whoever may read the opportunity. **Start the project** creates a restricted brief, moves the opportunity to In with that membership and adds only selected tasks. If interrupted, check the brief, record and Tasks before adding anything missing. The agenda links to readable briefs with the number of unassigned open tasks. The brief’s own next step is the project’s next step for everyone. When the brief has none, the In or Drafting opportunity with the earliest deadline supplies it, named as its source to those who can read it.

In **Work → Projects → Conversation**, try “What’s happening with this project?” Then ask “Are we ready to apply for the Harbor fund?” and “Draft the application for me to review.” In any other private **Chat**, name the project: “What’s happening with River Voices?” If no project or linked opportunity has that name, or more than one does, the brain says which ones there are. The brain can compare its recorded requirements with the brief, saved decisions, insights, tasks, dates and written material. What no record says is left out. Check the quotes and follow the source links all the same: a matching quote does not prove an interpretation. Gaps stay marked in the draft. Preparing it does not change shared records, send or submit anything.

The review searches all linked work records of supported types that the account can read at its permission level. It can include extracted text from up to twelve readable project documents. It does not read room transcripts, other conversations, group-only grants or arbitrary attachments. Mention distinctive terms to bring older records into the answer. The brain considers the brief and up to 40 excerpts (48,000 characters total), prioritizing the chosen opportunity, matching terms and then recent records. It reports partial coverage. When two sources disagree, check both quotes: a superseded decision is historical, not necessarily an open disagreement.

Ask “Who could help with wetland mapping?” or “What happened with similar applications across projects?” The brain looks for records about the same subject, whatever words or language they use, starting from your focus or a linked opportunity. It stays in the current project unless you ask for a wider search. It checks up to twelve additional recent readable active projects and 3,000 membership rows, returning at most eight examples plus readable application notes. Results are examples, not a complete history. A recorded decision maker or owner of completed work is a lead, not proof of authorship, expertise or availability. No profiles are stored and nobody is contacted.

If you correct the writing in your private Chat, open **••• → Private review preferences** on your message. **Suggest a preference from this message** considers only that message. Confirm a suggestion with **Remember** or close it without saving. One message can hold several wishes; each is remembered on its own. Future private project reviews, and the answers written from them, follow the chosen style. The correction is never used as evidence. The encrypted setting holds only a presentation choice; normal Chat history is separate. Use **Forget** in the same menu to remove it.

Ask “What changed since the last review?” in private Web Chat. The comparison covers the same account’s previous successful review of this project, even in another private thread. It identifies updated and newly visible records, not the exact previous wording. A missing record may have become unreadable; the count alone does not mean it was deleted.

Ask “Reassess the Harbor fund requirements” in the same private thread to compare matching requirements and the records cited for them. Only a record that changed, is new or is gone counts as a change. A requirement read differently from the same records is told apart from that. Ask explicitly for proposed wording to review changes to supported sections. For an event, milestone or review, compare its own written requirements rather than treating it as a funding call. Ask “What did we do last time?” to consult earlier decisions, outcomes, reviews and readable local application notes as precedent, not current evidence.

In the thread that prepared an application, try “Make that draft shorter.” The revision uses the last draft for this project and opportunity. If sources changed or a rewrite would alter requirements or their status, review the evidence again. The private comparison and draft are available for up to 24 hours for the five most recently reviewed projects, with encryption configured and up to 2,000 records per project including the brief. The comparison stores fingerprints, not earlier source text. The latest application sections are encrypted separately from shared records. Existing Chat history is independent.

Open **Work → Projects** for the work overview. Each row shows who carries the project, the next step and a progress bar over all the tasks you can read. **To do** includes all open tasks. **To take** counts the ones without an assignee. **Blocked** and **Doing** are separate. Done counts include older tasks, not only the latest twenty on the Tasks page. Dropped tasks and archived briefs stay out of the overview.

- Choose **Ask to carry** for a project nobody carries. An Admin approves or declines the request in the [Inbox](#the-inbox); until then the project shows who asked, nobody else can ask, and you can **Withdraw**. A declined request leaves the project without a carrier, and you can ask again. **Stop carrying** hands a project you carry back.
- Open a title for **Overview**, or the row’s **Tasks** link to work on them. **Conversation** opens a private conversation about the project. **Knowledge** links to its other records. When Calendar is available for the project, its **Calendar** shows the events and deadlines of the project's own records, not followed calendars. Use the main Calendar for setup and other calendars.
- An Admin chooses **Carry this** to take a project directly. On the project's page an Admin can also assign or change the carrier, or remove one. A new brief names a carrier only when an Admin creates it.
- The carrier is one team member, not a permission or an assignment to every task. The brief does not show the carrier, and no save of it changes one: not in Studio, on the drive or from an assistant. The brief’s file in the content folder does hold the carrier, and an operator’s edit there counts. Edit the brief to change the next step.
- Open a project to see its tasks and related records. **Take** assigns an open task to you only if it is still unassigned, a task kept for a group you are in included; Tasks shows you such a task too, and nobody outside the group. Without the right to edit tasks you read it there but cannot change it. **Take** and **Ask to carry** show when you may edit tasks or projects, by your role or [through a group](../packages/brain-cli/docs/brain-yaml-reference.md#groupactions). A task held by someone without an account is not to take. **New task** uses the same form and audience as the Tasks page, with this project selected. **Tasks** opens the same work filtered to the exact grouping value.
- **Talk about this project** opens a conversation beside the project. **Bring in people** starts a separate room; it does not share your private conversation. For a team-readable brief, you can explicitly opt in to letting the brain remember the room and add decisions, insights and tasks to the project. These records may be visible to teammates outside the room. Starting a room without that choice does not enroll it.
- A pickup notice offers **Undo** for eligible records. Removing an unchanged record removes its membership too. **Decided** and **Learned** link to the entry in **Memory** when available. Overturned entries are struck through. Use the Project filter in Memory to narrow the list to that exact membership. Membership never grants access.
- **Chat → Projects** remains above the conversation list. On a phone, open Conversations first. A project is a saved brief, not a Series, Topic, access group or published case study.

- Choose **New project** and give the work a name, goal and grouping value. Use the exact value already on your tasks or documents, or start with an empty project. Projects is available by default wherever Chat is enabled. No setup is required. It uses the grouping key configured for Tasks (`projects` by default, also used without the add-on). Existing Groupings rules take precedence. The default allows multiple projects per entry and creates no briefs or settings files.
- **Open brief** lets you edit the goal, instructions, title and phase. The grouping and value stay fixed. Completing or archiving the brief leaves its resources alone. Membership never grants access. Task progress and decisions reflect the visible resources on the current page.
- **New project chat** uses the saved brief, checked again on each turn. Add optional instructions and up to 12 resource links to a reviewable draft. No automatic send or approval. Pin chats, review bookmarks and see pending approvals or tracked jobs.
- **Link an existing chat** adds a personal shortcut across devices. It does not share the conversation or change its assistant context. Unlinking removes only the shortcut. Earlier conversations started from a collection still open with their original context.

**Chat** (Trusted) is the brain's own chat in Studio, at `/chat`. It needs `web-chat` (the `chat` bundle).

- On a phone, tap the speech bubble with a plus to start a new conversation. Use Back to return to the list. If the conversation is about an entry, open it from **•••**.
- The phone composer grows as you write. When you type sideways, the title bars step aside to keep your message and **Send** above the keyboard. Dismiss the keyboard to bring the bars back. Tap **+** to attach files. Swipe across the attachments to review them, retry a failed upload or remove a file. Scroll up to read earlier messages; **Jump to latest** resumes following replies.
- Drop files on the composer or paste an image into **Message**. Uploaded files stay attached to the draft until you send or remove them. MP4 results have playback controls. **Dictate message** uses browser speech recognition where available. The browser may send audio to its speech service. Choose **Start listening**, then review the transcript and choose **Add to draft**. This does not send the message.
- Ask from Home or search opens the question in the composer. If you already had an unsent message, choose **Switch draft** to go back to it. Its attachments stay with it.
- A new conversation offers up to four ways to start, drawn from what the brain has: its inbox, its publishing, its posts and notes. Choosing one fills the composer; nothing is sent until you send it.
- Use **@** to reference a saved entry. **Reply context** distinguishes references and files you supplied from sources cited in the answer. Preview a local entry to see its current text, which may have changed since the reply. A source from another brain opens on that brain.
- From a reply’s **•••** menu, choose **Save as note** or, where available, **Create draft**. Enter a title and choose who can read the copy. Only the reply’s Markdown is copied. Attachments, other messages and your unsent text stay in Chat. Creating a post draft does not queue or publish it.
- Open a message’s **•••** menu to bookmark it, copy text, edit a question, regenerate an answer or branch at that message. A branch copies text, not attachments or pending approvals.
- Search conversations by title or message text. A matching excerpt opens at the message when it’s in the loaded history. In **Conversation details → Summary & find messages**, review the opening question and latest reply, search the messages in view or jump to a bookmark. Use **Has bookmarks** to find conversations with saved messages.
- Expand **Preview current entry** on a local source or saved result. Choose **Reference in draft** to add a link, or **Edit beside reply** to change the entry’s body if you have permission. **Save entry** checks that the original hasn’t changed.
- Choose **Keep beside chat** to write in the canvas while you continue talking. **Ask for edits** copies the draft into a message for review. Like other message drafts, that text can sync before you send. **Compare & save** shows the original alongside your changes. **Save entry** updates the library. Syncing a draft does not.
- Each signed-in conversation can reopen one canvas. Wait for **Draft synced** before switching devices or reloading. The working copy, cursor and folded state are private to your account. Drafts over 250,000 characters stay in the tab. If another device changed the draft, review both copies before choosing one. If the library entry changed, compare it with your draft before adopting the latest version as the comparison base.
- To edit a passage, select up to 8,000 characters in either canvas view and choose **Rewrite selection**. This stages the quoted passage in the composer, not the rest of the draft. Edit the instruction above the quote and send it when ready. The usual conversation context still applies.
- Stay in the conversation for **Review rewrite**. Accept or reject each change, check the resulting passage, then choose **Apply accepted to draft**. Undecided changes stay out. Large rewrites may appear as one replacement. If the draft changes while you wait, dismiss the rewrite and select the passage again. Only the applied draft syncs, not the review choices.
- Folding keeps the draft. Closing the canvas clears its synced copy; confirm before discarding edits. Deleting the conversation also removes its canvas copies.
- **Background work** reconnects to recent jobs on this browser when you reopen the conversation. In **••• → Background work**, see tracked jobs and pending approvals across active conversations. Pausing or dismissing tracking doesn’t cancel or repeat the job. Open the conversation to decide on a request.
- Open **••• → Conversation memory** (or **Memory & playbooks**) to review possible decisions, commitments and insights quoted from messages. Edit a quote or write your own. **Draft restricted memory request** prepares a message; it does not save a memory. Send it and review the proposed action and visibility before approving.
- If you can create playbooks, choose **Turn this chat into a playbook**. Review the steps generated from your last eight requests, replace private details, and name the playbook. **Save draft playbook** creates a restricted admin draft, not an active run.
- Run a guide or a review in a chat only you can read. In a shared chat, guides for admins do not run or move on, and a review says to ask for it in a private chat. If you edit a guide while it is running, start it again to use the new version.
- When no conversation is open, the conversation list can suggest a pending review, an unfinished draft in this workspace or an unread conversation. **Not now** hides the suggestion without changing that conversation.
- Choose **Review together** to select proposed actions, then confirm your selection. Unselected actions stay pending. Review messages to other Brains individually. **Stop** ends the response, not background jobs or actions already completed.
- Pin conversations or filter by unread messages and pending approvals. Press `/` to search, `Alt+N` to start a conversation or `Alt+A` to jump to a pending approval.
- If Chat cannot confirm a send while you’re writing another message, it keeps the earlier request and its files separately in this tab. Send or clear the new draft, then choose **Review retry in composer**. Check the conversation before sending again: the first request may have arrived.
- Chat retries brief connection and server failures twice when loading sessions or history and syncing personal state. It does not resend messages, repeat approvals or save library entries. If only some conversations can load, the rest stay visible with a retry option. When access is denied, check the signed-in account rather than retrying repeatedly.
- Studio saves pins, reading position and the active draft’s text to your account on the brain, even before you send the message. Attachments do not sync with drafts. If two devices edit the draft, choose which version to keep.
- Actions the brain proposes, such as saving or changing an entry, wait for your approval in the conversation. Each request expires after 15 minutes. Ask again if you still want the action. If you disconnect after approving, check the conversation for the result before trying again.
- **History** lists past conversations. A conversation can be renamed, archived or deleted.

**Rooms and people** stand above your chats on a brain with a Matrix homeserver. The line under a conversation's name says who can read it and whether the brain is there; select it to see everyone. An admin can also [connect a Discord or Slack channel](./interface-setup.md#what-the-brain-shows-in-a-shared-place) there, so people take part in the room without leaving that app.

**A room with another team.** With **+ New → Open a room** you can also invite a team whose brain yours trusts. One of their admins sees the invitation in their own Studio and chooses who takes part. Everyone stays in their own Studio; people stand under their own team, and both brains are there. Each brain says there only what both teams may see. An admin can leave with the whole team: you can still read what was said until then, and so can they.

- **Everyone** holds the brain and every active Trusted and Admin person. It follows the People page.
- **A room** is for a few people, about one thing. Select **New**, then **Open a room**, name it and choose who is in it, with or without the brain. Anyone in it can add people from the team, who read from the moment they come in, and anyone can leave.
- **A group's room** follows a [people group](#brain): whoever is in the group and has a Trusted or Admin account is in the room. An admin opens it under **People**, **Groups**, with **Give it a room**. **Let the room go** leaves it to the people in it, as a room of their own.
- **A direct message** is for two people. Select **New**, then **Message somebody**.
- **Your ongoing chat with the brain** is the one you have in Element. Write in either place.

You write as yourself, and people who use Element or another Matrix app are in the same conversations. New messages arrive by themselves, and the list shows how many there are. What you read in Studio counts as read in your Matrix app too, and nobody is told.

In a room, type **@** and a name to mention someone. Mention the brain, or reply to it, and it answers with what everyone there may see. In a room without the brain and in a direct message, the brain remembers nothing and finds nothing in a search; whoever runs the server could still read them.

In a team, group or named room, **@everyone** mentions the people who have joined, including people from other teams, but not you or the brains. **@here** mentions only people sharing active status in this room on this Studio server. These mentions use normal notification settings. They do not call an entire connected Slack or Discord channel.

What waits for you is in [For you](#for-you), above your rooms. Under **Details → Notifications in Chat**, choose **All messages**, **Mentions & follows**, or **Muted**. These control badges and alerts while Chat is open, not Matrix or system push settings. With server encryption, saving preferences syncs the room’s mode, phrase and followed threads across your devices. Existing browser preferences stay local until you save. Without encryption, changes stay on this browser. If two devices change the same setting, refresh before deciding which to keep. The list checks for new messages about every 15 seconds. Busy rooms can move past the recent window.

- **React or pin** adds a shared Studio reaction or pin to a message. Select yours again to remove it. Other people’s pins stay. The pin beside the room’s name shows what is pinned; the magnifying glass there searches the room. A search matches words, senders and file names. Enter a term, then choose **Search earlier history** to check up to 20 more pages of readable messages at a time. Stop at any point or continue until the end of available history. Use **Earlier messages** to see older pins. The browser makes no separate search index.
- **Thread** keeps replies together. Everyone in the room can read them. **Follow thread** includes new replies in Mentions & follows. Files go to the main room. A normal **Reply** outside a thread still quotes a message in the main room.
- **Follow a phrase** in Details matches the first 240 characters of recent messages or file names on this browser. Following a thread or phrase does not use AI. To have the brain look for a topic, see [Ask privately](#ask-privately).
- **What did I miss?** appears above the messages once five or more are new, and tells you privately what was said. Large conversations are limited to a recent excerpt.

Choose **Live activity** to see what others share. Presence, typing and read receipts each start off. You can share any combination for this visit. Presence changes to away after a minute of inactivity. Typing never sends your draft. A read receipt means the latest message was on screen, not that someone understood it. Hiding the room pauses sharing; leaving or choosing **Stop live activity** ends it. Signals expire within 20 seconds without an update. No shared status does not mean someone is offline.

Attach files with **+** or paste them, up to 24 MB each. Images show in the conversation; select any other file to download it. A message that could not be sent stays with **Try again**.

Chat opens your own conversations. Reloading **Conversations** in the same tab keeps its search, filters and page. Studio keeps these navigation details in tab storage for your account, not in a shared link. Signing out clears them.

Admins monitor [Guest Ask](#guest-ask) separately in **Chat → Visitor questions**. Its **•••** opens **Spending**, the budget for what guests ask.

### <a name="brain"></a>Brain

Brain is who this brain is, what it knows and who it works with. Only destinations available to you appear.

- **Identity**: **Anchor Profile** (who the brain speaks for), **Brain Character** (its role and purpose) and **Style Guide** (its voice and visual rules), as tabs of one page.
- **Skills**, **Prompts**, **Playbooks** and **Assessments**: what the brain says it can do, the instructions it writes with, the steps it follows for a recurring job, and the strengths, gaps and risks it sees.
- **Memory** (Trusted, from `conversation-memory`): the decisions and insights picked up from chat, newest first, with who decided or stated each, where it came from, whether it still holds, and what it replaced. In a channel guests can read, only what team members say is recorded, not what [guests](interface-setup.md#what-the-brain-shows-in-a-shared-place) say. Entries recorded since a member last looked are marked New. Its **•••** opens the full lists of Decisions and Insights.
- **Agents**: the [peer brains](./agent-discovery.md) this one knows.
- **Capabilities** (Admin): enable or pause [delegated automation](../packages/brain-cli/docs/brain-yaml-reference.md#background-capabilities), including [publishing schedules](./publishing-integrations.md#newsletter). Each control explains the affected data and how work resumes. **Enabled** permits work; it does not guarantee that any job has run. Pausing keeps existing content and permissions. Jobs already running may finish; queued jobs that start during the pause skip that step. Enabling AI work can incur model charges.
  - **Topic discovery** catches up on eligible entries on the next relevant change or restart.
  - **FAQ drafts** considers new public replies only. Pausing doesn't hide published answers or stop checks for duplicates.
  - **Shared space memory** needs configured chat spaces. Pausing does not turn off recording or pending notices. After enabling, pickup can include messages recorded during the pause.

### <a name="settings"></a>Settings

Settings is who has access, what is connected, and your account. Everyone sees the pages they may change.

- **Models** (Admin): see what runs **Conversation**, **Knowledge & search** and **Image generation**. Choose **Change** and search by model name, ID or provider. For example, search `Luna 5.6` to find GPT-5.6 Luna if your account and [operator policy](../packages/brain-cli/docs/brain-yaml-reference.md#ownermodels) allow it. The picker groups available models by provider, with cloud and local processing marked separately. **Restore** returns a task to its operator setting. **Advanced settings** holds reasoning effort, local writing and vision.
  - Connect a provider directly in the picker or open **Manage AI providers** on this page to add, rotate, pause, resume or disconnect shared keys. The connection stays saved if you cancel model selection. Switch away from a provider and apply the change before disconnecting it. Operator-managed keys are read-only. Catalog access does not guarantee inference or tool support.
  - Review where content will go before saving. Cloud providers may charge for usage. A different search model requires explicit confirmation: it processes every indexed item again, even if you switch back. Chat waits for indexing. The page reports progress and failures.
  - Save changes for the next full restart, or use **Apply now** when the operator permits it. This briefly interrupts service for everyone and applies **all** saved changes, including key rotations. If a job or indexing is in progress, your changes stay saved. Use **Review and apply** when the Brain is idle. Otherwise ask the operator to restart web and worker together.
- **Connections** (Admin): manage [shared bots and outgoing email](./interface-setup.md#shared-connections-in-studio) and [newsletter delivery](./publishing-integrations.md#newsletter). **Add connection** lists available services, grouped by purpose. Choose a service, test access, review and connect. You can add multiple named Discord bots with separate channels. For Discord and Slack, **Team channel IDs** says [which channels only your team can read](./interface-setup.md#what-the-brain-shows-in-a-shared-place); in every other channel the brain keeps to public content. Choose **Manage** on an account to edit, pause, resume or disconnect just that account. Pausing keeps credentials; disconnecting forgets them but does not revoke them with the provider. Neither deletes existing content. A started listener or a successful check does not confirm delivery. Personal grants stay separate.
- **Sync** (Admin): check directory and Git status, review recorded issues and run **Sync now**. If your operator has approved a repository, set up [private GitHub sync](./directory-sync-git.md#connect-a-private-github-repository-in-studio) under **Connections → Add connection → GitHub**. Repository readers can see restricted files and history. Back up first, then restart the Brain after connecting.
- **People** (Admin), with four tabs:
  - **People**: everyone with access, their role, connected channels and status, and the brain's relationships with peer brains.
  - **Groups**: named sets of people, such as Board, to share records with at once. Create a group, add people with an active account and remove them again. Whoever is in a group reads every record shared with it. Deleting a group ends that access for all its members. Its records keep the group's name, so a new group with the same name receives them.
  - **Invitations**: **Add a person** invites someone as Admin or Trusted. Pending and past invitations are listed, with **Resend** and **Cancel**. With **Automatic** delivery the brain sends the link itself; with **Manual** delivery, copy the link the invitation shows, send it yourself and choose **Confirm delivered**.
  - **Access activity**: the access audit log. When many sign-ins fail in a day, one entry stands for most of them and says how many there were at least.
- **Alerts** (Admin): where the brain writes when something needs you.
- **Capacity** (Admin): every limit the brain runs under, and how full it is.
- **[Account](#account)**: your sign-in, devices and apps, and how Studio looks.

Two more pages are behind a **•••**:

- **Cleanup** (Admin, under Library → •••): choose **Compare** to open an older generated file and the newer one that stays. Select older copies on this page, then **Review removal**. Check the names and dates before confirming permanent removal. The brain checks again and keeps files that changed or are now in use, including in saved chats and queued or running jobs. If it can’t verify those uses, it keeps the file. **See where used** shows up to five references you can read per file. Choose **Show more uses** under a file to see the next five without losing your selections. The brain cannot check links shared outside it.
  - For an editable social post draft, choose **Use newer copy…** to compare the attachment with the newer file. Check the draft name and both files, then choose **Update draft**. Only that attachment changes. Both files stay, and nothing is published. Queued, failed and published posts have no replacement action. If the draft or either file changes, review them again.
- **Review attempts** shows verified empty entries from failed generations. You can remove one now or leave it for automatic cleanup 30 days after failure if it stays unused and untouched. **Retry** is available for your own recent Studio refinements when the full request can be verified. Review the current sources and confirm before starting another generation. Uploads, edited entries, unverified failures, failed publications, submitted work and saved history stay out of Cleanup.

### <a name="account"></a>Account

Tap your initial → **Account**, or go straight to **Security**, **Connected accounts** or **Apps & devices** from the same menu. Check your name, role and Brain before making changes. Phones and tablets show the settings list first. Select a row, then use Back to return to the list. On larger screens the list stays beside the form. Switching sections keeps unfinished edits while Account stays open.

- **Profile**: your name and role. On a brain whose Anchor profile names you, the name follows that profile, with **Edit Anchor Profile →**.
- **Notifications**: see whether reminders are on for this Brain on this device. Only shown when supported.
- **Appearance**: choose System, Light or Dark for Studio and Dashboard on this device. This does not change the public website.
- **Security**: your passkeys, active sessions and linked brains.
- **Connected accounts**: linked identities and personal plugin settings, such as your mailbox.
- **Matrix**: on a brain with its own Matrix server, your Matrix account, your recovery key, new devices waiting for approval, and your Matrix accounts elsewhere: the one on a brain you linked comes along by itself, others you link here. If another Matrix app made the keys to your messages first, your rooms are locked in Studio. Open them here with the recovery key that app gave you, or start over with new keys if you no longer have it.
- **Apps & devices**: installation, **AI tools** for the MCP address, and **Drive** for app passwords. Only available options appear. See [The Drive and Obsidian](./drive-and-obsidian.md).

### <a name="connect-an-assistant"></a>Connect Claude or ChatGPT

1. Open your name → **Account → Apps & devices → AI tools** on the Brain you want to use. If the section is absent, ask the operator whether your role and the Brain's [MCP setup](./interface-setup.md#mcp) allow it.
2. Follow the instructions for your assistant there. Use the address that page gives you, not the handbook URL. Check the destination and the account before approving access. Do not paste a passkey or setup link into chat.
3. Ask the assistant to find a harmless note you can already open in Studio. Ask for its title and a quote. Compare both with the original before using real material. The assistant is a separate service; review what it will receive.

## Private background briefings

In **Work → Projects**, choose **Set up a background briefing**, one project, the first daily time within 24 hours, and a day for the weekly review. **Start private checks** enables 28 days of checks on the running web host, even when Studio is closed. This needs server encryption. The times are fixed intervals from the first edition, so local time can shift with daylight saving. A missed edition is skipped, not replayed.

- Open **Background briefing** for the latest check, daily briefing and weekly review. These are private, not messages, calendar entries or shared reports. **Review before saving** opens a separate draft. Check the text and audience before sharing it. **Stop and forget checks** removes the schedule and its results, not a record already saved.
- Every 15 minutes the server checks the selected brief and up to 500 readable tasks, assignments, milestones, decisions, insights and reviews in that project. An incomplete read is not a complete briefing. A removed project, archived brief or lost project access ends monitoring. Checks use dates, ownership, status and explicit links, not an AI model or private conversation history. The encrypted results store references and reasons, not a copy of the documents.
- The next check can show a completed commitment or a newly unblocked task. A missing prerequisite does not count as done. A report filters out items no longer visible or relevant when opened, so it is not a historical audit. The weekly review covers recent decisions, completed work and outstanding risks. There is no automatic posting or change to the administrative Inbox. [For you](#for-you) says when a daily briefing is ready.

## From a signal to an action

**Work → Projects → Team pulse → Goals and outcomes** connects each open milestone to the goals of the projects it belongs to. A shared milestone counts linked tasks once. A goal with no visible open milestone, or a milestone with no visible linked tasks, is a reason to check the plan, not proof that work has stopped.

In a project, open **Project health → What to do next**. Inspect prerequisite chains, conflicting deadlines and work ready to start. The warnings are rules, not estimated completion dates. Project memory lists current decisions and lessons, with explicit links to outcomes where available. When deadlines conflict, prerequisites finish or assignments await review, admins can prepare a corresponding restricted playbook draft. It contains no copied project text. Activate and run it separately; the guide asks for a fresh check and approval before creating a review.

Under **Project records & brief**, the named coordinator of a proposed or working assignment can choose **Prepare private run**. Choose a room with the brain, edit the instructions and select **Ask**. Only the reviewed instructions and recent readable room messages are analyzed. The server checks the source revision and coordinator before starting. It uses the existing private room run, not a second queue. Return through **For you** or the room’s **Ask privately**. The result stays private until separately shared; the shared status and owner are not changed by running an analysis.

## Planning and reviewing project work

**Work → Projects → Team pulse** shows a rolling seven-day review of work you can see. Open tasks count once across projects. Overlap means the same task or the same assigned person in more than one project, not a match by title. The pulse lists recently updated completed tasks and decisions, current risks and assignments awaiting review. It refreshes while Projects is open. It does not send a weekly message or save a report by itself.

- **Review weekly pulse** opens an editable review. Check the audience carefully: your view can combine details from several restricted projects. Admin drafts start restricted. A shared record is readable by the team, not just participants in the source discussion.
- **Make a review playbook** prepares a reusable restricted admin draft with no project content embedded. Activate and run it through the existing playbook controls. The review step requires a creation receipt. Saving a playbook neither schedules a run nor grants prior approval for a future write.
- In a project, **Project records & brief** lists linked records and lets permitted editors create a milestone, assignment or progress review. Open the saved record to edit its owner, status and body. **Suggest brief update** prepares text from visible work; check the proposed addition and confirm before appending it. A changed brief must be reviewed again.
- **Timeline & commitments** shows dated milestones, linked tasks and dependencies. Take an unclaimed task first. As its sole owner, choose **Plan my task** to record a commitment, choose a milestone or select prerequisite tasks. Shared links must be in the same project. Missing prerequisites are unresolved, not completed. The sequence is advisory; it does not move tasks automatically.
- **Chat → For you** checks visible project commitments when opened and every five minutes while visible. A personal reminder appears when a commitment is blocked, waiting on another task, due within two days, overdue or unchanged for at least seven days. Completing or dropping the task ends the reminder. Nothing is sent to another person.

Room results stay private by default. **Save as review** copies reviewed text from a meeting, plan, retrospective or decision proposal, not the room transcript or evidence links. **Keep as an assignment** stages instructions and any result as a new record. Edit before saving. The record is independent of the private run and its expiry. It never starts, restarts or cancels an AI task. Creating these records requires the corresponding Studio permission.

## Coordinating work in rooms and Projects

After a review in private Studio Chat or Project Conversation:

- **Prepare request** opens a proposed question below the answer; asking for it in words, such as “Ask Sam whether the port agreed, for Harbor walk”, opens it straight away with Sam chosen. Choose a colleague you have a one-to-one conversation with, edit the words, then review the exact recipient and message. Only **Send** delivers it. The button appears where the brain has team chat and you have such a conversation. Review expires after ten minutes; Studio then says the message was not sent. If delivery is uncertain, check the conversation before trying again. For seven days, explicit replies in the room’s recent messages can appear in Chat and **For you**. A reply is not a commitment.
- **Work on draft** opens checked application sections in a private Canvas. It never replaces an open canvas. Sync requires an encryption key; an older working copy is encrypted when next accessed. **Save application** on an open restricted opportunity lets you confirm creating a restricted note and linking it without replacing the opportunity text. Edit the draft further and save again when you like: each save is a note of its own, so earlier ones stay. If the link is unconfirmed, check the note address and opportunity before trying again. Check referenced versions, or select text to review a rewrite. In Chat, ask for a revision and choose **Review revision** to compare a matching section with your actual edits. Only accepted changes are applied. Keep the original requirement headings so the sections can be matched. Asking for a revision does not send your private Canvas edits to the model.
- **Follow this** offers 28 days of private evidence checks without daily or weekly briefings. **Start following** checks the selected sources and membership every 15 minutes. A change names the affected requirements for another look, until you choose **Checked**; it does not decide whether they are met. One project at a time, up to 500 contributors. **Stop following this** ends the checks.

Under [Ask privately](#ask-privately), **Who promised what?** finds possible promises and unanswered questions. Expand one to check its source. **Copy reminder** prepares a draft, not a delivery. A response may be outside the recent messages. For an action, choose **Review as task** to edit the wording, project, due date and owner in the shared task form. Only submitting creates a task. The message link and excerpt are not attached; remove private details from the proposed title before sharing.

To work on something with the brain together, agree on the question in the room. One person asks it under **Ask privately**. In a local team room, **Share with the room** lets that person edit and post a progress message or result. Confirm the exact text for everyone in the named room. If the brain finishes while you edit, your text stays and you can start again from the answer. A later update from the same open panel replies in that thread. Teammates can discuss it there. Closing the panel loses the thread shortcut, not posted messages. Clearing private work does not retract posts. There is no automatic sharing, shared control of the private run or update button in connected or cross-team rooms.

In **Work → Projects**, expand **Project health** on a project. It counts visible open tasks per person (a shared task counts once for each owner), not time or spare capacity. It flags blocked or unclaimed tasks, overdue or upcoming dates within seven days, and tasks unchanged for at least 14 days. **Decision follow-through** shows current decisions and their explicitly linked open or completed tasks in this project. No visible link does not prove nothing happened. **Review as task** links an active decision shared with the team to a shared task, and is offered only where both are. The server checks the source revision and audience again. No title matching or automatic assignment.

## For you

**For you** is one list of what waits for you, above your rooms in Chat. Admins see the same list at the top of **Home → Inbox**; it stays personal and does not enter the Inbox counts, reminders or digest. When nothing waits, it is not there.

It holds, in this order:

- **Approvals** the brain waits for in your chats.
- **Questions and mentions.** A question in a direct message, or a message that mentions you in a room. It stays until you reply, answer in its thread, or write next in the same place. It also goes when the message is removed or you leave the room.
- **Your commitments** in the projects you can see: a task of yours that is blocked, waiting on another task, due within two days, overdue or unchanged for at least seven days. Completing or dropping the task ends it.
- **Your project briefing**, when the [daily one](#private-background-briefings) is ready.
- **News** on a topic you asked the brain to watch.
- **What you asked privately**, so you can find the answer again.

Select an item to go to it. The check mark puts it away, with **Undo** just below; a commitment comes back when its task changes. An approval goes when you decide it.

The list looks back over the last 60 messages in each room and leaves muted rooms out. With server encryption, the brain remembers what waits for you after newer messages push it out of that window. It keeps only where the message is, who sent it and when, not its words. Without encryption, the list shows what is recent and cannot put items away.

## Ask privately

In a room with the brain, **Ask privately** beside the room’s name asks the brain about the recent messages there. Only you see the answer. Nothing is posted.

- **Catch me up** tells you what was said recently.
- **What did we decide?** makes an editable proposal of a decision.
- **Who promised what?** finds possible promises and unanswered questions.
- **Take minutes** accepts an agenda and separates decisions, proposals, questions and actions. Choose **Update minutes** for a snapshot or **Start live minutes** for new room messages from that point. Live minutes check at most once a minute for up to ten automatic AI updates while visible. No microphone is used. After you end live updates, **Update minutes** still covers only that meeting. A failed update keeps the minutes you have.
- **Draft a plan** uses your goal and recent discussion to propose milestones, responsibilities and dependencies.
- **Who could help?** links relevant contributions to their speakers, not an expertise ranking or availability estimate.
- **Look back** looks for progress, obstacles, lessons and next experiments.

Expand a point to check the source. **Copy with sources** puts the text and links on your clipboard; it does not post, create records or assign work. Editing a summary does not change the proposed actions beside it. **Back** discards the review.

**Ask anything** takes your own question, such as a handover or an analysis. Work continues when you leave the page. It cannot post, change records or run tools. One question per person per room, up to five minutes to run. The answer waits there for up to an hour. With server encryption, the brain seals the question, status, answer and source fingerprints so completed work survives a restart. It does not save a second transcript. Without encryption, work stays in memory. Interrupted work is not run again automatically; after five minutes **Ask it again** returns your question to a draft. New messages in the room leave an answer in place. It becomes unavailable if a source message is edited or removed while it is among the recent messages the brain reads back, or if you or the brain leave the room.

### Watches and regular questions

Under the room’s **Details → The brain, for you**, with server encryption:

- **Watch for a topic** has the brain look for it for 24 hours, even with Chat closed. It checks for new messages about every 15 minutes and sends only new readable excerpts to the model, at most 96 checks per watch. What it finds is in For you, linked until the watch ends. If more was said than one check can read, the watch says so.
- **Ask something regularly** repeats a question **Daily** (7 times) or **Weekly** (4 times), starting within seven days. The interval is fixed, so local time may shift with daylight saving. The server skips missed slots, waits while your rooms are starting, and does not overwrite a question you asked yourself. Each answer is kept for a day or until the next run, and you get a reminder on devices where notifications are on.

You can have four of these at a time across all rooms. **Stop** ends one. They require continued account and room access, and the brain in the room.

### How the brain helps you

Under **Account → Profile**, **How the brain helps you** keeps what you write about your responsibilities, interests and how you like an answer. It is there with server encryption. **Forget this** removes it. It is used only when you tick **Use what my account says about me** while asking privately. It does not train the brain, change team memory or grant authority.

## <a name="one-page"></a>One page for you, others and the brain

Whatever you open has one page. A task, an opportunity and an event open beside the list they belong to; a note, a post and every other entry open in the editor. A link, a search result or a notification leads to the same page. What you see is what everyone sees: when someone else or the brain moves it or changes its text, your page follows without reloading.

For a note, a post or another entry in the editor, see [Ask the brain](#ask-changes). For a task, an opportunity and an event:

- **Edit text**, or **Edit event**, turns the title and text into a form where they stand. You keep what you are typing when someone changes something else about it. If someone else changed the text itself, **Save** says so and keeps your words: copy them, then **Cancel** to see theirs.
- **Ask** opens beside it. Ask the brain to move it, to change its text or to call it off, and it does so on the page itself.
- **Open in editor** opens the whole entry, with every field and who can read it.

<a name="ask-page"></a>**Ask about a whole page.** On Tasks, Opportunities and Calendar, **Ask** with nothing open is about everything the page shows, at the filters you chose: "What is stuck here?", "Which of these is due first?", "What is on this month?". Tell it what to change and it can take several tasks at once: "Move the two tasks about the tour to Doing and make them due on 9 January". A change to several items waits for one approval, which names each item and what happens to it. Open an item and **Ask** is about that item; close it and it is about the page again. Each page has one conversation, which only you see. You find it in Chat too, with a link back to the page.

## The Inbox

The Inbox (Admin, in Home; from `unified-inbox`, part of `core`) gathers everything that waits for a decision, from every plugin that contributes items, urgent first. It is not a second store: each item stays owned by its source, and acting on it changes the source. Filters for source and urgency stay in the page's address. After opening an item from the list, use browser Back to return to the same filters. Keyboard focus returns to the message if it is still in the list. On phones, tap **High priority** to show urgent items across the current source selection, not just the visible page. Tap it again to remove the priority filter, or **Clear** to remove all filters. An accent line marks urgent rows alongside their written priority. The source count and warnings distinguish an empty inbox from an unavailable source.

Sources include:

| Source           | Items                                                                                                                                                                                    | Actions                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Conflicts        | An edit from a Studio save, the drive, a file in `brain-data` or a git pull that was made over an older version and was not saved over the current one. The detail shows the difference. | **Apply this version** (confirms), **Keep current** |
| Blocked tasks    | Blocked action items (with `action-board`).                                                                                                                                              | **Resume**, **Done**, **Drop** (confirms)           |
| Channel notices  | Notices of what the brain picked up in a chat space that it could not post there (from `conversation-memory`). **Open in Memory** opens the first decision or insight it covers.         | **Post the notice**                                 |
| Projects         | Requests from team members to carry a project. A request leaves the Inbox once the project has a carrier or is archived.                                                                 | **Approve**, **Decline**                            |
| Contact requests | New contact form submissions (with `contact`).                                                                                                                                           | **Done**                                            |
| Quiz results     | Quiz results whose taker left an email (with `quiz`).                                                                                                                                    | **Done**                                            |
| Recurring checks | Alerts from the brain's scheduled checks. Each stays open until an Admin resolves it.                                                                                                    | Resolve                                             |

**Capture as note** starts a **Restricted** note for admins, even on Team brains. Review it before choosing **Create**. Its address doesn’t use the subject. **Track as a task** opens a form on Tasks using the item’s identifiers, not its title or summary. Check who can read the task and remove private details before creating it. Tasks can have a wider audience than the Inbox.

Other plugins add their own, such as mail (`email-workflows`) and FAQs. From an item you can also open its source entry, capture it as a note, or **Discuss in chat**. A daily digest lists open items by title. In chat, the brain reads the Inbox with `unified-inbox_list`, which gives each item's ids and the actions its source offers, and acts on items through the workspace; see [Workspaces in chat](#workspaces-in-chat).

## Workspaces in chat

In private Studio Chat, try “Show my tasks as a board” or “Show April’s deadlines on the Calendar.” The same pages open beside your conversation, one at a time: ask for the other and it takes the place of the first. Use **Ask** on the page or keep talking in Chat. “Which are blocked?” asks a question; “Show the blocked tasks as a list” changes the view. Search, a status and due order are the list’s; the board shows its columns. Switching to due order keeps undated cards at the end. The Calendar counts occurrences and dated entries in the requested month, not undated records. A deadline stays linked to its source and never reserves time. If a calendar could not be read, the page still opens, and the brain says that its counts are a minimum. On smaller screens choose **Open Tasks** or **Open Calendar** and return with **Back to Chat**. If you open a task from Calendar, Back checks access and reopens the calendar in this conversation. Save task edits explicitly. If you try to close the page with unsaved edits, choose **Keep editing** to return to the field or **Discard and continue** to leave without saving.

You can say “the first one”, “those” or “the last in To do”: the brain knows the order in which you see its first 40 rows. Name the column or day if more than one could fit. When something moved a moment ago, or a row is gone, the brain names the one it takes you to mean and asks before it changes anything.

Type **Go back** by itself in private Chat to return to the previous view in this tab. From the first view it closes the page. In a private page Ask, it returns to the preceding filters while that panel is open. This only moves the page: it never undoes a change to a record, posts a message or runs an approval. Browser Back still works independently.

The brain's agent reads and works the same workspaces Studio shows, for whoever it is talking to and at the level the brain gives them, through two tools. That includes a chat speaker who has not linked an account and a local client over MCP stdio, as with every other tool; an action records them as its doer. They belong to the brain, not to Studio, so a brain without Studio, such as a core-only one, has them too:

- `workspace_read` lists the workspaces the person may open. For one workspace, it returns that workspace's data, the filters it takes and the actions the person may run on it.
- `workspace_run` runs one action on up to 50 items, such as marking a batch of Inbox items done or moving several tasks.

A batch asks once, listing each item, and so does an action that confirms in Studio. A single item of an action Studio runs in one click runs straight away, as it does there. An action that confirms is checked again just before it runs, and an item that changed in the meantime is skipped and reported. One item that fails does not stop the rest. Runs go through the workspace's own actions, so its permissions, steps and confirmations hold as they do in Studio.

The agent never sees an item's original text in the Inbox, only what the list shows. It is never offered an action whose result is a credential, such as a passkey setup link or the Matrix recovery key. MCP clients reach both tools through `chat`, or directly in debug mode.

## <a name="guest-ask"></a>Guest Ask

Visitors use `/ask` or a site's Ask box. **Setting a budget under Chat → Visitor questions → ••• → Spending can let visitors spend it.** There is no separate guest switch in Studio. Check [guest access and spending](./interface-setup.md#switching-guest-chat-on) before changing the shared budget. The operator can block guest chat independently.

**Chat → Visitor questions** shows readiness, usage, recent questions, screening and costs. **Save as note** keeps a visitor's question as a note. The `ask-content` entry supplies welcome copy and suggested questions.

## <a name="the-public-dashboard"></a>The public dashboard

The public Dashboard uses your website’s colors and fonts across the overview, readings and both maps. Without a site theme, it uses Rizom’s design. Studio always uses Rizom’s design.

On a brain with a Dashboard, admins can open **Publishing → Site → ••• → Dashboard appearance** to preview its content. Write an introduction of up to 280 characters and optionally choose a logo or avatar and cover from public Library images. A blank introduction uses the profile description. The name still comes from the profile. Covers crop to fit, so keep important details near the centre.

Under **Featured on the overview**, choose a published work, published answer, topic, skill or connected Brain to feature, or leave the selection on **Automatic**. The picker only offers records available to visitors. If a selection stops being public, the dashboard falls back to an available record.

**Save appearance** publishes the changes to this brain’s Dashboard only. **Discard changes** restores the saved settings. Leaving with edits asks for confirmation. The preview shows your draft; **View published Dashboard** shows what visitors see. Making an image non-public removes it from the public card without changing its visibility elsewhere.

The dashboard is the brain's public card, at `/` on a brain without a site and at `/dashboard` on one with the `site` bundle. It shows only public data. A signed-in person who opens it goes to Studio instead; **?view=public** shows the public card from Studio's identity menu.

The overview introduces the Brain in its owner’s words. Visitors can open **Knowledge**, **Network** and **Skills** from the illustrated branches or the menu when those records are available. In **Knowledge**, **Follow a word** shows matching excerpts from different kinds of public records. **About & connect** includes contact routes, system status and, with the `wishlist` add-on, the [wishes](#wishes) asked for most. Visitors can read published answers and edit example questions without starting a conversation. When `plugins.dashboard.ask` is on and Ask is served, opening **Ask** starts the embedded guest chat.

In **Knowledge**, choose a topic to highlight its entries on the terrain map. **On this map** links to public readings in that topic. **Further reading** shows other records that mention the topic by name.

**Network** distinguishes approved connections from pending review and sightings through peers. A connected Brain’s profile can show a public skill alongside a reading from this Brain, with the word they have in common highlighted in both excerpts.

When Ask is available, visitors can start with a reading or choose **Use in Ask** on a skill example. They can edit the draft, copy it or keep reading. **Open Ask** takes the question to chat for review, without sending it. If automatic transfer is unavailable, copy and paste the draft instead.

## <a name="wishes"></a>Wishes

A wish records something the brain was asked for and cannot do, such as sending text messages when no tool for it is installed. It needs the `wishlist` add-on (`add: [wishlist]` in [`brain.yaml`](../packages/brain-cli/docs/brain-yaml-reference.md)); no bundle includes it.

**Making a wish.** Ask the brain for something it cannot do. It says so and proposes to save a wish, which waits for approval like any other entry the brain proposes. Something your account may not do is not a wish: the brain explains the limit instead. By default only an admin's request can become a wish, because creating one takes the same permission as other entries without a rule of their own. To open it to Trusted people, set `create`, `update` and `publish` to `trusted` under `permissions.entityActions.wish`: a wish is saved as Public, which takes the right to publish. Visitors cannot make one.

**The same wish again.** When a new wish asks for what an earlier one does, even in other words, the brain raises that wish's **Requested** count instead of adding a second. A declined or finished wish counts on as well.

**What it holds.** A title, a description of what was asked, a status (`new`, `planned`, `in-progress`, `done` or `declined`), a priority (`low` to `critical`; a new wish is `medium`) and the number of times it was asked for.

**Who sees it.** Trusted people and admins find wishes in the **Library** and can ask the brain to list them. Visitors see **Top Wishes** on the [public dashboard](#the-public-dashboard), under **About & connect**: the ten wishes asked for most, the latest updated first among equals, each with its title and the number of requests. Declined wishes are left out, and the description, status and priority are not shown. The website, search and Guest Ask leave wishes out. Because visitors read the title, keep names and private details out of it.

**Acting on a wish.** An admin opens it in the Library and changes its status or priority. To decline one, set the status to `declined` and, if you like, give a **Declined Reason**. It then leaves the public dashboard. To remove one, delete it. The status is a record only: it starts no work and tells nobody.

## Related docs

- [Content Management](./content-management.md)
- [The Drive and Obsidian](./drive-and-obsidian.md)
- [Publishing Integrations and Site Add-ons](./publishing-integrations.md)
- [Interface Setup](./interface-setup.md)
- [Agent Discovery](./agent-discovery.md)
