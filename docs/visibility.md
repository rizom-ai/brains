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

A team Brain normally keeps decisions and action items it picks up from conversations **Shared**. In Studio, a fresh Home tab and new Library notes also start **Shared** on Team brains. Home remembers an explicit audience choice in that tab. This does not change existing notes, uploads or file sync.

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

## <a name="copies"></a>Where else can the information go?

- **Chat and models.** An audience controls readers, not where processing happens. Before uploading sensitive text, check the channel's members and ask the operator which providers handle chat, indexing and files. A local chat model alone doesn't make every step local.
- **Website.** Public is an audience, not a publication command. A draft is not an access control. [Check publication separately](./troubleshooting.md#post-not-live).
- **Other Brains.** Approving an outbound contact is different from trusting it to read Shared material. A trusted peer can take a signed copy of eligible Shared entries. [Check both directions](./connect-brains.md).
- **Files and history.** Repository readers, backup operators and people who have downloaded a file can have copies outside Studio. Git history can keep older versions. Review access to the repository before [connecting Git](./directory-sync-git.md).

## <a name="wrong-audience"></a>I saved something for the wrong audience

Limit the audience immediately, or ask an admin to do so. Check the reopened entry and the synced file. If it appeared on a site, update the live site and verify the public URL signed out. Tell the responsible administrator what was exposed and where. Treat shared links, prior downloads, messages, Git history and caches separately. Making an entry Restricted cannot recall a copy someone already took. If it included a credential, have its owner revoke or rotate it with the provider.
