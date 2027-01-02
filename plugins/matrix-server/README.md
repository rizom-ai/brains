# Matrix Server Plugin

`@brains/matrix-server` gives a brain its own Matrix homeserver at its domain. The plugin and the `matrix` bundle front a Tuwunel homeserver with forwarding, the well-known documents, the `@_brain` bot and the `matrix-homeserver` client, and keep a room for each trusted peer, opened and closed by `a2a:peer-trust-changed`.

## How it fits together

- **Sign-in.** auth-service is an OpenID Connect provider with a fixed `preferred_username` per person, so a person signs in to the homeserver with their brain account and passkey. A provisioned OAuth client can declare the identity its sign-ins prove, which the brain records as a verified claim. The homeserver keeps a deleted person's account, so their username is never given out again, and the brain signs the account out everywhere. Where the brain signs a person in itself, it says which account they got (`recordSignInAccount`): a person whose name somebody had before gets another one.
- **Chat.** `@brains/chat` talks Matrix through `@beeper/chat-adapter-matrix` 0.2.0, held there by the lockfile and a version-keyed patch (`patches/README.md`) that adds `isDM`, records direct invites in `m.direct` and adds the `isDirect`, `inviteAutoJoin.accept`, `inviteAutoJoin.joined` and `inviteAutoJoin.failed` hooks. The `matrix` channel delivers straight to the homeserver.
- **Delivery in encrypted rooms.** Notifications, invitations and link messages go out encrypted there or not at all. The job worker asks the web process, which holds the bot's crypto, for the encrypted form over `matrix:encrypt`, and sends it from the bot's fixed delivery device, so a retry never posts twice. While that encryption is still starting, delivery throws and the job tries again. It is refused with `matrix:recipient-no-device` when the recipient has no Matrix device yet, since nobody could ever read the message, and with `matrix:encrypted-room` when the brain holds no keys. Rooms delivery opens itself are encrypted when the bot is; without held keys, unencrypted rooms work as before.
- **A peer's room.** `src/peer-rooms.ts` turns encryption on when both bots can read it: this start's chat device and a `brain-chat-` device of the peer's bot have keys, which `/keys/query` tells over federation. It looks when the peer is trusted and every minute until it is on. Until then the room stays unencrypted, and the log says once which peer it waits for. No version is exchanged: a bot that holds keys reads an encrypted room whatever its brain's version, and each brain turns over only the room it keeps. A peer that gave up its keys may still list its old device, so its bot would be taken for one that can read.
- **Provisioning.** The brain writes the homeserver's configuration and secrets into the directory they share, and the chat interface asks for the bot's password over `matrix:bot-credentials`. The deploy runs Tuwunel as a Kamal accessory when `brain.yaml`'s bundles include `matrix`, restarts it when the brain writes a new configuration, and takes an online backup of it before each deploy.
- **No admin.** Nobody is an admin of the homeserver, the bot included. Tuwunel makes the first account its admin by default, runs what an admin writes in the `#admins` room after `!admin`, and writes every registration and report there. The bot registers first, so `grant_admin_to_first_user` is off. On a homeserver from before that, `src/admin-room.ts` takes the bot out before its chat starts: it removes the `#admins` name, since Tuwunel keeps its last admin in the room that has it, and leaves. Anyone else who was made an admin there is none any more either. `admin.room.create` stays on: without it Tuwunel does not make its own `@conduit` account, and a person whose username is `conduit` would be an admin. What people report to the homeserver reaches nobody, as before; its log has it. Backups and restores need no admin.
- **Held keys.** The brain holds each person's Matrix recovery key and its bot's, sealed in runtime state by the shell, with a key it derives from `BRAIN_ENCRYPTION_KEY`. Without that secret it holds no keys: the bot chats without encryption and people set up their own keys in their Matrix app.
- **The bot's devices.** Each start gives the bot a fresh chat device and a device for its keys. It records in `matrix-server.bot-instances` every 10 seconds that it runs and which devices are its own. The newest start removes the devices of starts that have not said so for 60 seconds, so in a deploy the older container keeps answering until it stops.
- **People's devices.** The brain has one device on each active person's account, called "your brain". It sets up their keys before their own Matrix app does, so the app asks them to confirm their identity instead of to create a recovery key. See below.
- **Keys made elsewhere.** When someone's Matrix app made their keys first, the brain leaves them alone and their rooms stay locked in Studio, with a link to the Matrix section of their Account. There they choose between two ways:
  - **Enter the recovery key.** The brain opens the account's secret storage with it and compares what is inside with the keys the account published. Only if they match does it keep the recovery key and start a device. Nothing changes on the account. A key that does not match is refused, and nothing is kept.
  - **Start over.** The brain makes new keys, a new backup and a new recovery key. Tuwunel asks for the person's confirmation before it replaces keys, and the brain gives it through the same sign-in it uses for its device. It asks for that confirmation before it changes anything, so a refusal leaves the old keys working. If the brain stops halfway, it finishes at its next start. Their Matrix app then asks to be confirmed again. Once it is, it hands the older messages it can read to the new backup, and Studio opens them too. Messages no app can read any more stay closed.
- **Own account.** Each person's Matrix section of their Account in Studio shows their account, a new device waiting for approval and the accounts they linked. The account on a brain they sign in through comes along by itself: auth-service announces it on `auth:identity-linked`, the bot invites it to the rooms they share, and it goes only with that brain. The one-time link is for accounts elsewhere. Their agent reads the same with `matrix-server_account` and approves or declines a device or unlinks an account with `matrix-server_act`, asking first where Studio does. The recovery key and linking an account stay in Studio.
- **Names.** The bot shows under the brain's own name and follows a change of it. New accounts get the person's name alone: the homeserver's default of adding 💕 to every name is turned off, and the brain takes it off names the homeserver assigned earlier, for people whose keys it holds. A name someone chose is never touched.
- **A chat ready to use.** The brain opens each person's direct chat with its bot, once, from its device on their account: private, encrypted, readable from the invitation on and listed among their direct chats, as when they start one in a Matrix app. It waits until the chat interface says it answers direct messages. Someone who already has a room with only the bot keeps that one, and a chat someone leaves does not come back. Not for people whose keys another app holds: the brain has no session on their account. A direct chat the bot invited them to, as delivery does, is accepted for them and encrypted first, if only the two of them are in it. A chat that will not open is tried again after a minute, then ever less often, at most hourly.
- **Locally.** The `matrix` test app runs it all beside a local homeserver from `scripts/local-homeserver.ts`.

Peers' encrypted rooms were verified between two local Tuwunel 2.0.0 homeservers. The rest was verified against Tuwunel 2.0.0, from an empty directory, with Element Web 1.12.38, and live on smoke and rizom-team: federation between them and their shared rooms, a peer brain's bot answering only when it mentions this brain, and passkey sign-in from a Matrix client.

## People's devices

`src/devices/` runs them, in a process of its own (`matrix-devices`) beside the brain. `brain start` starts it when the bundles include `matrix` and `BRAIN_ENCRYPTION_KEY` is set. Starts without a supervisor (`brain chat`, a startup check, the source runner) have no such process and leave the devices alone.

- **The process.** It listens on a socket only the brain's user can open, answers every call within a limit, and can send as a person, read a page of a room and follow it. The supervisor starts it again when it ends or falls silent, after one second at first and at most a minute. The brain goes on meanwhile; its health check `matrix-devices` is degraded once the devices are away for a minute, or when a person's device keeps failing to start or is held back.
- **The library.** `@matrix-org/matrix-sdk-crypto-wasm`, the one matrix-js-sdk uses, with a small sync loop of our own. It asks for a browser's IndexedDB, which `store/indexed-db.ts` gives it on `bun:sqlite`. All devices share the library's memory, so a crash in it, or a call that does not end within 30 seconds, ends the process, and it starts afresh from the disk.
- **One person's trouble.** Devices take turns at the library, and one byte beside each store says that the library is at work on it. When the process ended by a crash or was killed for its silence, the next one finds that byte and holds the person back for a minute, while everyone else runs. When it happens to them again within a day, they get a new device, the way a damaged store is replaced: it starts without the data the library failed on, nobody has to approve it, and older messages come from the key backup. If the new device ends the process too, the trouble is in what it takes over, and the person waits, sixteen minutes and then ever longer, up to six hours. The health check reports them, and someone has to look at the cause. After a day without trouble the count starts over. A process killed for another reason, such as a lack of memory, may count against whoever was at work.
- **The stores.** One encrypted file per person in `matrix-devices/` beside the brain's databases. The key to each is sealed with the brain's other held keys. They hold keys and no messages: pages come from the homeserver. One call to the library is one transaction, on disk before the homeserver is told. After a write that fails, as on a full disk, nothing more is written.
- **One owner.** A store is locked by the process that uses it. During a deploy the new brain asks again every two seconds until the old one has closed it.
- **Older messages.** A new device runs first and then takes in the older room keys from the account's key backup, 50 at a time, with as long a rest after each as it took. Where it is, is stored with the keys, so a restart goes on from there. People's histories come in one after another. A page read before its keys are in fetches them itself. 50,000 keys take about half a minute, 42 MB to download and 320 MB in the store.
- **Backup.** The stores are not in it. An old copy would give out one-time keys a second time and break people's conversations. Each device therefore leaves a mark with its account, renewed at every start and every hour, and a store that does not match is not used. The person gets a new device from their recovery key, their app sees it as confirmed, and older messages come from the key backup. A device from before there were stores is replaced the same way, and the old one is removed from the account.
- **People who leave.** A suspended person's device stops and their keys stay. When someone is removed, their store, session and held keys are deleted; if the homeserver is away, the brain tries again until it is done.

What is not covered: a copy of a store taken after the last mark and put back within the hour is not noticed. A crash between signing a person in and keeping that session leaves a device "your brain" without keys on the account, which the person can remove in their app.

**Upgrading the library.** The version is exact, here and in `packages/brain-cli`. A test fails when the library asks something new of the browser. Then run `bun run crash-sweep`, which ends the process at every write to disk and checks that every message is read once and every older room key came in; the tests run a short form of it.

## The team's room

`src/kept-room.ts` keeps a room called _Everyone_, with the brain and every active Trusted and Admin person. It needs `BRAIN_ENCRYPTION_KEY`, as people's devices do.

- **The room.** Encrypted, by invitation, and readable from the moment someone is invited. The brain makes it when there is none. It finds it by its address, `#everyone:<server>`, and uses it only when its own bot made it. During a deploy two brains run; the one that claims the making first makes it.
- **Who is in it.** Every minute, and when a person's device first runs, the members are put in step with the People page. Someone with a Public account is not in it: they see only what is shared with them. The brain's device joins for the person; linked accounts on other servers are invited. Someone suspended, removed or made Public is taken out on every account, and comes back with their access. An invitation that fails waits a minute, then twice as long each time, up to a day; at a day, one warning in the log names the person and the account.
- **Only the brain brings people in.** A stranger would lower what the brain may say there, so members cannot invite, remove or ban.
- **In Studio.** `src/team-rooms.ts` answers the rooms contract (`shared/contracts/src/rooms.ts`) through each person's own device. How far they read is their `m.fully_read` mark; the read receipt it sends is private. Files are encrypted and opened in the brain (`@brains/utils/matrix-media`), which keeps none; Studio shows PNG, JPEG, GIF and WebP in place and hands anything else over as a download, so nothing somebody sends runs on Studio's address.
- **Leaving.** Someone who leaves, or turns the invitation down, is not brought back.

## A group's room

`src/group-rooms.ts` keeps a room for each people group that has one, the way the team's room is kept, at `#group-<group id>:<server>`.

- **Who is in it.** The group's members with an active Trusted or Admin account. Someone with a Public account stays out, though the group's shared records reach them.
- **How fast.** At once when an admin changes the group or somebody's access (`auth:people-changed`), and every minute, as with the team's room. Its name follows the group's.
- **What the brain knows there.** It also finds and reads what is shared with the group, as the members see it in Studio, while everyone in the room or invited to it is in the group (`rooms:group`). With only one other person there it is a private chat, which reads what that person's level allows.
- **What it keeps to itself.** What was said and answered there is replayed only in that room while it is the group's. Decisions, insights and action items picked up there are restricted records shared with the group, named `...-group-...` and never read by the team's pickup.
- **Letting it go.** When an admin lets the room go, or deletes the group, the people in it stay and may bring others in. Giving the group a room again takes the same one back.

## A room with another team

`src/visiting-teams.ts` lets two teams share a room, each from its own brain and homeserver. A team here is a brain this one trusts (`a2a:peer-trust-changed`), under its name in the agent directory.

- **Inviting.** Someone opens a room with another team, or invites one into a room of theirs. That invites the other brain's bot and nobody else. Both brains are always in such a room. A room about an entry takes no other team.
- **Answering.** The invited bot does not join by itself. Its brain shows the invitation to its admins, only while it trusts the team that asks; an admin says who comes, and then the bot joins and brings those people in. Declining leaves the invitation. Someone whose keys another Matrix app holds is only invited, and accepts and reads the room there; Studio tells them so. Until they answer, anyone of the team in the room can withdraw the invitation under **Who is here**; the brain does it as whoever made the room, since the homeserver lets nobody else. If the trust ends first, it is taken back too. Everyone reads from the moment they are invited.
- **What the brains say.** The rule for any shared place: people a brain does not know count as public, so each answers with public content only, from the invitation on. Nothing said there feeds pickup. Each answers when it is mentioned, by its own name or, from Studio, by its team's.
- **Who is there.** Studio puts people under their own team by the server of their account, and marks their messages with it. Each side can add its own people only. If the trust ends, the other side's people stay, shown as strangers, and an admin can still leave with the whole team. Labels that say a message came from another app, or from the room itself, count only from this brain's own accounts and people.
- **Leaving.** An admin can leave with the whole team and the brain. The room is remembered (`matrix-server.left-rooms`) with the names of who was there, and its people can read it back until where they left; the homeserver keeps to that. If the brain cannot make someone leave, because their app holds their keys or their account is on another server, whoever made the room can still take them out; otherwise the brain and the admin stay too, and Studio says it did not work. The other team goes on without them and can invite them again.

A team that made a room and comes back into it needs a key server: Tuwunel 2.0.0 looks up its own signing key there. It asks matrix.org by default. A homeserver set to use none cannot come back into its own room.

## A note from a room

**Note** on a message in Studio picks it; **Make a note** opens a new note with
what was picked: who said it and when, quoted, and a link back to the first
message. Nothing is saved until the person saves it. A note from the team's
room starts as _shared_. One from a group's room is written for that group:
only its members read and edit it. Any other starts as _restricted_, or as
private as that person can make one. It is offered to whoever may create notes.

The link opens the room at that message, however far back, for someone who
reads the room. It tells anyone else that the message is not there for them. A
post made from the note leaves the link out.

## A room about an entry

**Bring in people**, in Ask beside an entry, opens a room about that entry. The
room's own state says which (`ai.rizom.entry`, a type and an id), so every
person's Studio finds it: beside the entry, and in Chat under _About an entry_.
In another Matrix app it is a room like any other, named after the entry.

- **Who can be in it:** the plugin asks Studio who can read the entry, when the
  room is opened and again when someone is added. Anyone else is refused. The
  room stays with its people when the entry is later closed to some of them;
  the link then leads nowhere for those.
- **What the brain knows:** each time it answers, it reads the entry as everyone
  in the room may see it. An entry only admins can read stays unknown to it
  there, also when only admins are in the room, and it says so.
- **Passages:** a selected passage begins the message as a quote (`> …`), up to
  4,000 characters.

What someone asked the brain alone about the entry stays theirs.

## What someone missed

A room in Studio shows where the new messages begin, counted from how far the
person read in any app. With five or more, it offers **What did I miss?**: the
brain reads back to that point, at most 250 messages, and tells it in a few
sentences, to that person alone. It is kept nowhere. If there was more than it
could read, it says so.

Only for a room the brain is in: `rooms:missed` hands over nothing from any
other, so what is said there never reaches the model.

## What becomes memory

What is said in the team's room feeds the shared space memory, as in a configured chat space, and what is said in a group's room feeds that group's. Every other room feeds none: visibility knows levels, not the few people who were there. One exception records nothing as memory: in a brain set to propose comments (`captureComments`), what people of the brain say in a room about an entry is read to propose comments on that entry, to the people in that room and nobody else, until one of them accepts one. What was said is taken out of the brain's store again once it has been read. A notice in a room lists what was picked up. Matrix has no buttons, so it is taken back in Studio.

## More rooms and direct messages

Studio lists every room a person's account is in, whichever app it was made in.

- **The list.** `src/account-rooms.ts` asks the homeserver with one sliding sync request without a position, which is always complete and leaves the messages waiting for the person's device alone. `src/room-glimpses.ts` reads the last message and the number of new ones, again only when something was said.
- **Making one.** `src/room-making.ts` makes a room as the person who opens it: encrypted, by invitation, closed to guests, and readable from the invitation on. Members may invite, and Studio offers only the people on the team. A direct chat is made once per pair and used again.
- **Invitations.** One from a teammate is accepted for the person when their list is asked for. One from anybody else is not.
- **With or without the brain.** The brain is invited like anyone else. Where it is not a member it reads and remembers nothing.
- **Leaving.** It takes out the account on this server. A linked account elsewhere stays until the person leaves with it.

## A channel of another chat app

`src/doors/` connects a Discord or Slack channel to a room, so people take part from there. An admin who is in the room does it under **Who is here**. It speaks to the chat interface over the `doors:*` contracts only (`shared/contracts/src/room-doors.ts`), which know neither app.

- **Which channel, which room.** A channel the brain's bot listens in and that is marked as the team's, connected to one room. The brain has to be in the room, and nobody from outside the team. A direct message or a room about an entry takes none.
- **Who writes.** What a teammate writes on Discord comes in from their own Matrix account, if their Discord account is linked. Anyone else gets an account the brain alone holds, `@_door_discord_<id>:<server>`, shown as "ines.m (Discord)". It is no person of the brain: no sign-in, no place on the People page. What they may ask of the brain is what they may ask in their channel: the chat interface asks whom the account speaks for (`rooms:door-speaker`) and applies the rules for that Discord user there. One more such account per channel stands for the channel and reads the room for it. Its password and recovery key are derived from the homeserver's registration secret, so a channel can be connected again after its accounts were let go.
- **Both ways, once.** `door-relay.ts` reads the channel after the last message it took in and the room after the last event it passed on. What came from one side carries a mark (`ai.rizom.door`) and never goes back. A message gets a transaction id from the one it copies, and a post on Discord is noted before it is made and looked for after a crash. If a side cannot be reached, its messages follow later, in order. The two directions do not wait for each other. A message that cannot cross while both sides answer holds up the ones after it for half an hour at most; then it is left out and the room is told. The channel is told too when a message of the room was left out, for that reason or because its key never came: one note for all it is missing within an hour. A long message that was cut off goes on where it stopped.
- **Changes.** Edits and deletions follow. Every five minutes the newest page of the channel is compared with the room, for what happened while the brain was away. Reactions and Discord threads do not go over. Slack's threads do: an answer in one answers, in the room, the message the thread is about. An answer in a thread about something older than the newest 200 messages is found only if Slack tells of it while the brain runs.
- **The brain.** It answers once, in the room, and the answer goes to the channel. Whatever the bot is called there, a mention of it reads as the brain's own name in the room. Its answer says which message it answers (`ai.rizom.answers`, which no Matrix app shows), so on Slack it lands in the right thread. The chat interface leaves a connected channel alone. The room keeps its level: the accounts of a door count as the team, since an admin confirmed who reads the channel.
- **Stopping.** When the channel is no longer marked as the team's, someone from outside enters the room or the brain leaves it, nothing goes over from then on, and the room is told why.
- **Editing.** Only its writer can change what went to the channel, as in Matrix apps. An edit is an event of its own with the new words in it, so it is removed with the message.
- **Removing.** An admin removes what one person wrote there, or everything on disconnecting. It is redacted in the room, blanked in the stored conversation and gone from its search (`rooms:forget`). Notes made from it stay; Studio lists them. The brain needs the right to remove others' messages for this, which it gets on connecting if whoever connects made the room; without it, what a teammate wrote before leaving the room stays there, and Studio says that not everything was removed. A message still waiting for the brain's turn is not stored or answered any more. Someone can ask the brain for it in the channel (`matrix-server_ask-removal`), which shows the admins that they did. The messages on Discord stay.
- **The other app's rules.** Slack's API terms (effective October 10, 2025) forbid persistent copies for apps offered to other organizations, so each team connects its own Slack app, never one shared by all brains. Discord's Developer Terms and Developer Policy (both effective July 8, 2024) do not mention relaying. They allow keeping what a bot collects as long as its stated function needs it, if it is encrypted at rest, removed when its writer or Discord asks, covered by a privacy policy, given to no third party and not used to train a model. They also ask for its deletion once the team stops using the bot. That is why every message from there is marked, why a connected channel cannot be in a room with another team, and why disconnecting asks what to do with what came in.
- **Not tried yet.** Discord is in use by a team. Slack has only been run against a stand-in for its API: try it on a real workspace before relying on it.

## Risks

- **Federation is open by default.** Server ACLs restrict brain-created rooms only. Rooms that people create themselves federate with any server, as on any Matrix homeserver.
- **A young adapter.** 0.2.0 has a single maintainer organization, and the brain carries a patch for it. An upgrade must rebase or drop the patch and keep the direct-message tests and a live direct message passing.
- **The Chat SDK core is held at 4.41.1.** A root override keeps the Matrix adapter's looser range from lifting `chat` past the other adapters. Upgrading the Chat SDK means moving the override with them.
- **A homeserver put back from a backup signs everyone out.** The brain's [nightly backup](../../packages/brain-cli/docs/deployment-guide.md#nightly-backup) holds the homeserver's configuration, database and media from one instant. A restored homeserver forgets one-time keys, because some were given out after the backup, and every sign-in: an app that is ahead of the older database would pass over new messages until the database caught up. `src/restore.ts` puts those commands in `tuwunel.toml` for its first start. The deploy starts the homeserver before the brain, which then writes the file without them.
- **A lost configuration file orphans the bot.** The secrets live only in `tuwunel.toml`; if it is deleted while the database stays, the brain writes new secrets and the bot can no longer log in to its existing account. The predeploy backup and the homeserver's own backup keep them together.
