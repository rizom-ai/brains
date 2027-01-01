# Who can see my information?

New Studio notes start **Shared** on Team brains and **Public** elsewhere by default. Check the audience shown before saving. A personal Brain is not a private folder. You don't need a website for public callers to read a public note. Making something Public takes the right to publish it: without it, Public is not offered and new entries start **Shared**.

## <a name="choose-an-audience"></a>Public, Shared or Restricted? Choose an audience

| I want to share with…        | Choose     | Check before saving                                                                                                 |
| ---------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| Anyone, including visitors   | Public     | Could I put this in a public answer?                                                                                |
| Everyone with trusted access | Shared     | This includes Trusted members, admins and Brains granted trusted access. It is not limited to a project or channel. |
| Administrators only          | Restricted | Other admins can read it too. Only admins can choose this level.                                                    |

If none fits, keep the material out of the Brain. **Restricted does not mean “only me”.** A role determines what someone can do, not just what they can read. A sign-in alone doesn't give someone permission to create a note.

## <a name="check-a-note"></a>Check note permissions in Studio

1. In **Studio → Home**, write a harmless example: “We chose Saturday support because the shop is busiest then.”
2. Choose **Shared**. Check that the button says **Save shared note** before selecting it. For an admin-only example, choose **Restricted** instead.
3. Open the saved note in **Library → Notes**. Read the audience above the text. To change it, use **Details → Visibility**, save and reopen it.
4. For the Shared example, ask a trusted colleague to open the same note. Don't make a real confidential note Public to test access.

A team Brain normally keeps decisions and tasks it picks up from conversations **Shared**. In Studio, a fresh Home tab and new Library notes also start **Shared** on Team brains. Home remembers an explicit audience choice in that tab. This does not change existing notes, uploads or file sync.

## <a name="files"></a>Pictures, PDFs and translations follow their entry

- Nobody can read a picture in an entry, a PDF or social image made from it, or its translation without being allowed to read the entry.
- When several entries show the same picture, anyone who can read one of them can read the picture.
- Make the entry Restricted and its files are hidden with it. Make it Public again and they are back.
- A picture that was already more private than its entry stays so.

Studio shows the audience a file has by itself. It can say Public while the entry that holds the file is Restricted; the entry decides.

## <a name="before-sync"></a>Before syncing a folder

Use an empty vault or folder. Keep the originals outside it. For a new Markdown note, set the audience **before** copying it into the synced folder. Add `visibility: shared` to the existing YAML header, or start a new file like this:

```markdown
---
visibility: shared
---

# Saturday support

We need someone to answer on our busiest day.
```

Use `restricted` instead for an admin-only note. With the Drive, a new note without visibility starts Public from someone who may publish notes, such as an Admin, and Shared from anyone else; omitting the field when editing an existing note keeps its stored audience. Check the first sync plan and verify one saved note in Studio before copying the rest. See [Drive and Obsidian](./drive-and-obsidian.md) or [local folders](./guides/self-hosting.md#bring-a-folder).

### <a name="groups"></a>Keep files for a group

An Admin can keep a record for the people in one or more [groups](./studio.md) by naming them in its file:

```markdown
---
visibility: restricted
groups:
  - Board
---

# Minutes
```

- The members of **Board** read the record, and so do administrators. A member with a Public account, such as an advisor, reads it too, and reads nothing else that is not public: under **Library → Shared with me** in Studio, or by asking the brain over MCP or in a direct message. With `visibility: shared`, everyone with trusted access reads it too.
- The name is the group's name in **People → Groups**; capitals don't matter. If there is no such group yet, only the people of its level read the record until an Admin creates it.
- To place many records at once, add `groups` to their files and sync, or save them on the drive as an Admin. Take a name out to end that group's access. To take out the last one, write `groups: []`: a file without the line keeps the stored groups.
- A `public` record is not kept for a group. A synced file that says both is not imported; a Markdown file is set aside as `.invalid`.
- Only an Admin can change `groups` through Studio, the drive or the brain's tools. Whoever can write to the content repository can change it there, as they can `visibility`.
- A PDF or EPUB carries both fields in its `.meta.json` file. An image file cannot carry them, so a brain rebuilt from its files leaves an image without its groups.

## <a name="copies"></a>Where else can the information go?

- **Chat and models.** An audience controls readers, not where processing happens. Before uploading sensitive text, check the channel's members and ask the operator which providers handle chat, indexing and files. A local chat model alone doesn't make every step local.
- **Website.** Public is an audience, not a publication command. A draft is not an access control. [Check publication separately](./troubleshooting.md#post-not-live).
- **Other Brains.** Approving an outbound contact is different from trusting it to read Shared material. A trusted peer can take a signed copy of eligible Shared entries. [Check both directions](./connect-brains.md).
- **Files and history.** Repository readers, backup operators and people who have downloaded a file can have copies outside Studio. Git history can keep older versions. Review access to the repository before [connecting Git](./directory-sync-git.md).

## <a name="wrong-audience"></a>I saved something for the wrong audience

Limit the audience immediately, or ask an admin to do so. Check the reopened entry and the synced file. If it appeared on a site, update the live site and verify the public URL signed out. Tell the responsible administrator what was exposed and where. Treat shared links, prior downloads, messages, Git history and caches separately. Making an entry Restricted cannot recall a copy someone already took. If it included a credential, have its owner revoke or rotate it with the provider.
