# Seminar Plugin

`@brains/seminar` lets a brain hold seminars between its approved peers: one question put to every peer, and their exchange kept as a `seminar` entity and shown on its site. Its first use is `suspicion.rizom.ai`, which reads Marx, Nietzsche and Freud together through the three book brains `karl`, `friedrich` and `sigmund.rizom.ai`. The brain holds no author's text: every word an author says comes from his own brain's answer.

## A seminar

A seminar is an exchange, not three answers side by side:

1. **Openings**: the question goes to every approved peer at once.
2. **The chair's turn**: the brain reads the openings, decides whose opening stands, and puts one follow-up to each of the others naming the claim to answer and a work of his own to answer from. It never quotes for him.
3. **Challenges**: the others answer, each given the opening he answers.
4. **Rejoinder**: the one who stood answers the challenges.
5. **Where they meet**: the chair's closing paragraph, citing only sources the turns carry.

The owner starts a seminar in Studio chat with `seminar_hold` (anchor only); it runs as a job of a minute or two and about nine model turns, and never retries. `seminar_hold` with a `seminar` and `from` (`chair-turn` | `closing`) redoes a draft from that step; openings are never redone, and a published seminar is not redone. A seminar is written only by its job (`create` and `update` never, `publish` admin) and stays `draft` until the owner publishes it. `plugins.seminar.guidance` tells the chair which works a peer's brain lacks, so it never points him there; `plugins.seminar.peers` orders the columns.

Peers are asked through `a2aTurnContract` (`shared/contracts/src/a2a-peer-asks.ts`): saved, approved peers only, messages up to 32,000 characters sent as written, one attempt within `plugins.a2a.turnTimeoutMs` (90 seconds by default); a timeout or refusal is recorded on the turn. Every message ends by asking the peer to answer from his own works, in the seminar's `language`, keeping quotes in the language of their text: the language is stated, never inferred from the quotes in the message. It also says that the answer is for publication: a brain that answers a seminar question answers in public, in full and with its sources. That is why the answers do not mark the seminar as written from another brain's content; what the question was asked with still does.

## Stored form

`seminar/<slug>.md`: a flat header (`question`, `asked`, `status`, `language`), then `## Turns`, one section per turn with its `round`, `speaker` (a peer's agent id, or `chair`) and name as labeled lines, its text or the reason a peer did not answer, whom it addresses, and its sources as a linked list; then `## Where they meet` with the sources it relies on. A peer's text is stored verbatim: no model turn stands between his answer and the page.

## References

A seminar is a conversation between the authors' brains, not a scholarly edition. Quotes and citations are each brain's own, kept as it gave them, and hint at where the words come from. Where an author names a section his brain read by its siglum (`JGB-II-40`, `GW X, 267`), the page links it to that section; a looser reference ("GM II §8") stays as he wrote it and points the reader to the work. Under each turn the sections his brain read are listed, linked.

## Live questions

A question asked in chat or over A2A is answered, not saved: the brain puts it to its peers with `network_ask` (with `plugins.agents.askAllApproved` so every peer is asked), gives each answer under its author's name without merging them, adds no quote or citation a peer did not give, says when a peer had nothing, and closes with where they meet and part. These rules ship as the plugin's instructions.

## Site

`@rizom/site-seminar` supplies the routes; the templates live here. `/` opens on the newest seminar, `/seminars/<slug>` reads an exchange top to bottom with the openings and challenges in columns, `/notes/<slug>` holds the brain's notes, and `/ask` is the question box once guest chat is open. Quotes keep their language (`lang`), and the books theme carries a reader from a seminar into the authors' brains in the same paper and ink.
