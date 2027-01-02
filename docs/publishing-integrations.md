# Publishing Integrations and Site Add-ons

A brain publishes to its own site out of the box. This page covers the integrations that carry content further (LinkedIn, newsletters, the AT Protocol), the services that support publishing (analytics, stock photos, LinkedIn profile import) and the opt-in site add-ons that collect input from visitors (contact form, quizzes and other forms).

Each integration is off until it is selected and given its credentials. Some are members of a bundle; others are add-ons selected with `add:`. Operator-managed secrets go in `.env` and are referenced from `brain.yaml` with `${VAR}`, except the few the brain reads directly (noted below). The full variable list is in the [brain.yaml Reference](../packages/brain-cli/docs/brain-yaml-reference.md#integrations). A deployed brain receives only the variables listed under `env.secret` in `config/deploy.yml`, so add any you use there (see the [Deployment Guide](../packages/brain-cli/docs/deployment-guide.md)).

## At a glance

| Integration     | Capability        | Selected by                 | Credentials                                                  | Results show up in                                                     |
| --------------- | ----------------- | --------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Social posting  | `social-media`    | `publishing` bundle         | LinkedIn token or connection; Bluesky `ATPROTO_APP_PASSWORD` | Studio → Publishing → Queue; LinkedIn, Bluesky                         |
| Newsletter      | `newsletter`      | `publishing` bundle         | Buttondown or Resend keys                                    | Studio → Publishing → Queue; site footer signup                        |
| AT Protocol     | `atproto`         | `federation` bundle         | `ATPROTO_APP_PASSWORD`                                       | The brain's PDS repo                                                   |
| Site analytics  | `analytics`       | `site` bundle               | `CLOUDFLARE_*`                                               | Studio → Publishing → Traffic; `system_analytics`                      |
| Stock photos    | `stock-photo`     | `publishing` bundle         | `UNSPLASH_ACCESS_KEY`                                        | Image entries; cover images                                            |
| LinkedIn import | `linkedin-import` | `add:`                      | A LinkedIn app, or the managed broker                        | Studio → Settings → Connections → LinkedIn profile; the Anchor profile |
| OAuth broker    | `oauth-broker`    | `add:` (central brain only) | The provider app's client id and secret                      | Nothing visible; it serves other brains                                |
| Contact form    | `contact`         | `add:`                      | None (alerts use `notifications`)                            | `/contact`; Studio Inbox; owner email                                  |
| Quizzes         | `quiz`            | `add:`                      | None                                                         | Your quiz pages; Studio Library and Inbox                              |
| Forms           | `form`            | `site` bundle               | None                                                         | The form's page; its target's records                                  |

## Social posting: LinkedIn and Bluesky

The `social-media` capability (in the `publishing` bundle) keeps social posts as `social-post` entries: short posts drafted for LinkedIn, written by the AI in the brain's voice, as the Anchor. With a LinkedIn access token, the content pipeline publishes queued posts to LinkedIn: text, an image from `coverImageId`, a native PDF document post from `documents`, or a video from `videoId`. A post goes out with one kind of media: a video before documents, and documents before an image. A video is an MP4, MOV or WebM of up to 50 MB and 3 seconds to 10 minutes, kept as a `video` entry when it is attached in chat and saved. LinkedIn takes MP4 only and refuses the others at publish; publishing uploads it to LinkedIn in parts and waits up to five minutes for LinkedIn to process it, and any failure fails the publish. A published post records `platformPostId` and `publishedAt`.

```yaml
plugins:
  social-media:
    platforms:
      linkedin:
        accessToken: ${LINKEDIN_ACCESS_TOKEN}
        # Post as an organization instead of a person (needs the w_organization_social scope):
        organizationId: ${LINKEDIN_ORGANIZATION_ID}
      bluesky:
        identifier: your-handle.bsky.social # or the account's DID
        appPassword: ${ATPROTO_APP_PASSWORD}
    autoGenerateOnBlogPublish: true
```

- Each post names its `platform`; it publishes only once `platforms` has that platform's section. A post for a platform without one fails its publish with where to add it.
- To publish with a connection instead of a token, add `linkedin-publishing` and leave the `linkedin` section empty. The Anchor enters the brain's LinkedIn app in **Studio → Settings → Connections → LinkedIn posting**; **Save and connect LinkedIn** goes straight to LinkedIn's approval. Another Admin can save the app too, and the Anchor then connects under **Settings → Connections → LinkedIn**, where they also reconnect when the 60 days are over. With a page number, posts go out on that page; its app needs the Community Management API. The app and the token are kept encrypted on the brain, which needs `BRAIN_ENCRYPTION_KEY`.
- Without `accessToken`, LinkedIn posts publish with the Anchor's LinkedIn publishing connection; without either, they are kept and can be drafted, but not published.
- Bluesky posts are text of up to 300 characters, sent as the `identifier` account (a handle or DID) with an app password. Links are clickable, and the first gets a card with the linked page's title and description; a post with `coverImageId` shows the image instead. A post with `videoId` goes out with the video in place of the card, its links still clickable: the brain uploads it through Bluesky's video service (`video.bsky.app`) as the account, waits up to five minutes for it to be processed, and embeds it with the post's title as alt text and the video's frame size. Bluesky takes videos of up to 300 MB and 10 minutes, and a video over either fails the publish before anything is sent. The account needs a verified email to post video, and Bluesky limits how many videos it posts a day. Bluesky posts carry no documents. `pdsEndpoint` defaults to `https://bsky.social`. A published post records its `at://` URI as `platformPostId`.
- `autoGenerateOnBlogPublish` writes a draft for the first configured platform (LinkedIn before Bluesky) for each blog post when it is queued. The `publishing` bundle turns it on; it defaults to `false` otherwise.
- The `publishing` bundle also schedules social-post generation daily, skipped while a social-post draft is waiting. A scheduled post shares a recent published blog post no social post was written from yet.
- Ask the brain to write a post from text, from a blog post or deck, or from a prompt (`system_generate` with `social-post`).

Posts move through the Publishing board in Studio like any publishable type: Drafts, Queued, Published, Failed, and May have gone out when the platform never answered (see [Studio](./studio.md#publish)). Before you send such a post again, the brain asks Bluesky whether it has it. LinkedIn cannot be asked: check the profile or page yourself. Sites can list them with `social-media:social-post-list` and `social-media:social-post-detail`.

## <a name="newsletter"></a>Newsletter

The `newsletter` capability (in the `publishing` bundle) keeps `newsletter` entries and, with a delivery provider, sends them. Choose one provider, Buttondown or Resend.

With `plugins.newsletter.ownerDelivery: true` and no deployment provider, admins configure **Studio → Settings → Connections → Add connection → Newsletter**. Supply a Buttondown key (double opt-in) or a Resend key with access to the verified sender domain and segment; with Resend, the signup form also needs the brain's own [outgoing email](./interface-setup.md#email). Use a separate key from transactional mail. Testing checks read access without creating subscribers or sending. Disconnect before switching provider or segment. Rebuild the site after connecting, pausing or removing newsletter delivery to update the signup form. The operator controls `autoSendOnPublish`; pausing suppresses automatic sends, without replaying skipped posts.

With `plugins.content-pipeline.ownerSchedule: true`, **Studio → Brain → Capabilities → Publishing schedules** controls scheduled publication, queued checks and scheduled draft generation together. Pausing stops the scheduler, not manual publishing, other automations or deliveries already in progress. The queue remains and overdue work may run on resume. The operator sets cron expressions. Personal LinkedIn OAuth stays with the Anchor in Publish, not in shared connections.

For deployment-managed newsletter credentials:

```yaml
plugins:
  newsletter:
    provider:
      type: buttondown
      apiKey: ${BUTTONDOWN_API_KEY}
      doubleOptIn: true # default: new subscribers confirm by email
    autoSendOnPublish: false # default
```

```yaml
plugins:
  newsletter:
    provider:
      type: resend
      apiKey: ${RESEND_API_KEY}
      segmentId: ${RESEND_NEWSLETTER_SEGMENT_ID}
      from: ${RESEND_NEWSLETTER_FROM} # a verified sender
      replyTo: ${RESEND_NEWSLETTER_REPLY_TO} # optional
      topicId: ${RESEND_NEWSLETTER_TOPIC_ID} # optional
```

With a provider:

- Newsletters publish through the content pipeline, so they appear on the Publishing board. A sent issue records `sentAt`. When the provider never answers, the issue is **May have gone out** and is not sent again until you check and choose **Send again…**. The brain then asks Buttondown whether it has the issue, and sends nothing if it does. Resend is not asked: look at its broadcasts first.
- In the mail, links to entries lead to their page on the site, links within the site have their full address, and pictures are shown. This needs the brain's domain. A draft, an entry without a page or a picture that is not public is there by its words, and the log names a picture that was left out. The brain serves the pictures at `/newsletter-pictures/<id>`, so an issue that was sent keeps them as long as the picture and the newsletter provider stay.
- The footer signup form gives new, existing and unsubscribed addresses the same response. A visitor confirms by email before anything changes on the list:
  - **Resend** sends no confirmation, so the brain mails one: a link to `/subscribe/confirm` on the brain's configured domain, where one button subscribes the address, or subscribes it again after it unsubscribed. The link works once, for a day. Until then nothing changes at Resend. This needs the brain's [outgoing email](./interface-setup.md#email) and a domain; without them the form is not shown, a posted signup is refused, and the log says why at the start. Rebuild the site after setting up email. The brain mails one address at most three times a day and sends at most 100 confirmations an hour.
  - **Buttondown** mails its own confirmation to a new address with `doubleOptIn: true`; with `false` a new address is on the list at once. An address that unsubscribed or never confirmed gets that confirmation too, with either setting and at most three times a day, and is on the list once it follows it. Any other address Buttondown already has is left as it is and gets no mail. Unsubscribing someone keeps them on record as unsubscribed, and ends a paid subscription. The API key can be of any version.
- Another capability that signs someone up, such as Paperstage's paid waitlist, goes through the same confirmation, unless it verified the address itself with a mailed link or, with Resend, the address is on the list already. The visitor is answered the same either way.
- The public signup endpoint accepts up to 10 attempts per hour from one network and 100 across all visitors, including malformed submissions. Of the 100, only 20 go to networks that made an attempt in that hour already; the other 80 are kept for a network's first, so a few networks cannot close the form for everyone. Further attempts get HTTP 429 until the window resets. Behind a proxy other than Cloudflare, set [`http.proxy`](../packages/brain-cli/docs/brain-yaml-reference.md) to match it. Until then the brain cannot tell visitors apart, and all of them together have the 20.
- Admins can list, add and remove subscribers with `newsletter_subscribers`; an address an admin adds is subscribed at once, without a confirmation.
- `autoSendOnPublish: true` mails each blog post once, when it is first published, now or from the queue. The brain writes a newsletter from the post and puts it in the publishing queue, where it goes out like any other issue: it appears on the Publishing board, waits while the schedule is paused, and is **Failed** or **May have gone out** when the send goes wrong. Publishing the post again, such as after a correction, sends nothing, also when you deleted its newsletter. A post that arrives already published, or a draft that already has a `publishedAt` date, is not mailed. To mail one of those, write a newsletter from it and publish that.

The `publishing` bundle schedules a weekly newsletter draft (Mondays), skipped while a draft exists or when there is no post to draw from. Without a provider, newsletter entries are still kept and drafted, but not sent.

## AT Protocol

The `atproto` capability (in the `federation` bundle) publishes the brain to an AT Protocol PDS, such as a Bluesky account. `ATPROTO_APP_PASSWORD` is read directly from the environment; the account identifier goes in `brain.yaml`:

```yaml
plugins:
  atproto:
    pdsEndpoint: https://bsky.social # default
    identifier: example.com # handle or account DID
```

With an identifier and an app password, publishing is automatic and the capability has no tools:

- When the brain starts, it writes its brain card as `ai.rizom.brain.card/self`, and rewrites it when the brain's identity, Anchor profile or skills change.
- When a public entry of a type with an AT Protocol projection is published, it is written as a record (for example `ai.rizom.brain.post` for blog posts and `ai.rizom.brain.socialPost` for social posts). Updates keep the record current; an entry made non-public or deleted has its record deleted.
- A PDS outage never fails the local publish; the failure is logged.

The records and their schemas are described in [ATProto Lexicons](./atproto-lexicons.md). The plugin's README covers DIDs, discovery and the lexicon authority setting (`plugins/atproto/README.md`).

## Site analytics

The `analytics` capability (in the `site` bundle) reads site traffic from Cloudflare Web Analytics. Create a Web Analytics site for your domain in Cloudflare, then:

```yaml
plugins:
  analytics:
    cloudflare:
      accountId: ${CLOUDFLARE_ACCOUNT_ID}
      apiToken: ${CLOUDFLARE_API_TOKEN} # needs Analytics:Read
      siteTag: ${CLOUDFLARE_ANALYTICS_SITE_TAG}
      # Only when the domain is not proxied through Cloudflare:
      beaconToken: ${CLOUDFLARE_ANALYTICS_BEACON_TOKEN}
```

If the domain is proxied through Cloudflare (automatic setup), Cloudflare injects the tracking beacon and you leave `beaconToken` unset. Otherwise set it to the site token from Cloudflare's JS snippet, and the brain adds the beacon to every page it builds.

What you get:

- **Traffic snapshots.** A daily check stores each day's traffic in weekly `traffic-snapshot` entries (restricted, read-only), and backfills earlier days Cloudflare still returns.
- **Studio → Publishing → Traffic** (Admin): choose **Today** for Cloudflare totals since midnight UTC, including the most-read pieces, pages, referrers and countries. Refresh to update; live reads are reused for 30 seconds and can lag. If Cloudflare is unavailable, Studio says so instead of reporting zero. The 7, 30 (default), 90 and All ranges use completed days ending yesterday, with a daily chart and publish dates. The owner's own pages (`/studio`, `/login`, `/dashboard`, …) are counted apart.
- **Reports** for Admin callers through `system_analytics`: `traffic-overview`, `traffic-series` and `traffic-by-entity`. Ask the brain ("how did last month's posts do?") or call them directly.

## Stock photos

The `stock-photo` capability (in the `publishing` bundle) searches Unsplash. It offers its tools only with an API key:

```yaml
plugins:
  stock-photo:
    apiKey: ${UNSPLASH_ACCESS_KEY}
```

`stock-photo_search` returns candidates with previews. `stock-photo_select` stores the chosen photo as an image entry, with the photographer's attribution, records the download with Unsplash as its terms require, and can set the photo as an entry's cover image. Ask the brain to find a cover for a post and it uses both.

## LinkedIn profile import

The `linkedin-import` add-on fills the Anchor profile from the Anchor's LinkedIn profile. It appears in **Studio → Settings → Connections → LinkedIn profile**, only to the Anchor (an Admin who is the Anchor):

1. **Connect LinkedIn** sends you to LinkedIn's consent page and back. The token is stored encrypted in your Account settings, under **LinkedIn**; it never reaches the browser.
2. For each of name, headline, industry, location, website and the profile story, the page shows the profile's value, LinkedIn's value and what an import would do: **Fill** (the profile has no value, or still holds a placeholder), **Keep yours** (you wrote something different) or **Same**.
3. **Import from LinkedIn** asks for confirmation with the fields it would fill, and writes only if neither side changed since the preview.

**Disconnect LinkedIn** forgets the token. Only members in the European Economic Area can consent to the LinkedIn API this uses (Member Data Portability). Account settings need `BRAIN_ENCRYPTION_KEY`.

Configure either your own LinkedIn app or the managed broker, not both:

```yaml
add:
  - linkedin-import
plugins:
  linkedin-import:
    # Your own LinkedIn app, approved for Member Data Portability (3rd Party):
    oauth:
      clientId: ${LINKEDIN_IMPORT_CLIENT_ID}
      clientSecret: ${LINKEDIN_IMPORT_CLIENT_SECRET}
      redirectUri: https://brain.example.com/linkedin/oauth/callback
```

```yaml
plugins:
  linkedin-import:
    # Or through a managed broker that holds the LinkedIn app:
    broker:
      url: https://connect.example.com
      instanceId: ada
      secret: ${LINKEDIN_IMPORT_BROKER_SECRET}
      returnUri: https://ada.example.com/linkedin/oauth/broker/return
```

The redirect URI must end at `/linkedin/oauth/callback`, and the broker return URI at `/linkedin/oauth/broker/return`. Without either, the add-on registers nothing.

## OAuth broker

The `oauth-broker` add-on runs on one central brain that holds a provider's app secret and its single registered callback, so other brains can connect to that provider without holding the secret. Today the provider is LinkedIn, for `linkedin-import`.

```yaml
add:
  - oauth-broker
plugins:
  oauth-broker:
    publicUrl: https://connect.example.com
    providers:
      linkedin:
        clientId: ${LINKEDIN_BROKER_CLIENT_ID}
        clientSecret: ${LINKEDIN_BROKER_CLIENT_SECRET}
    instances:
      - id: ada
        secret: ${BROKER_INSTANCE_ADA_SECRET} # at least 32 characters
        returnUris:
          linkedin: https://ada.example.com/linkedin/oauth/broker/return
```

Register `https://connect.example.com/oauth-broker/callback/linkedin` as the LinkedIn app's redirect URI. Each instance brain uses its `id` and `secret` as `instanceId` and `secret` in its own `linkedin-import.broker` config. The broker hands each brain a one-time grant, valid for two minutes, that the brain redeems server to server; it keeps no credential afterwards. Removing an instance revokes it. Without instances the broker serves no routes.

## Contact form

The `contact` add-on puts a contact form on the site at `/contact`, with no configuration:

```yaml
add:
  - contact
```

- The form asks for a name, an email and a message. `/contact?topic=…` prefills the message; after sending, the visitor sees `/contact/thanks`.
- Each submission is a `contact-request` entry: always restricted, never embedded or searched, kept until you delete it.
- The owner is alerted by email through `notifications`, with the sender's address as Reply-To, so you answer from your mailbox.
- New requests are in the Studio Inbox under **Contact requests**; **Done** marks one handled.

The add-on depends on `notifications`, `studio` and `unified-inbox`. Configure the alert recipient and transport through `notifications`. To reword the form, add a `form` entry with id `contact`: it changes the words and fields, never the path.

## Quizzes

The `quiz` add-on serves quizzes you define as `form` entries that target `quiz-result`. There are no built-in quizzes.

```yaml
add:
  - quiz
```

- A quiz is a form with `choice` or `choices` questions and optional `scoring`: dimensions with outcomes, where each option counts toward an outcome. Each dimension's highest-scoring outcome is its result, shown on the thanks page. A quiz can also take readings from its results: how alike two parts scored, a line looked up for a pair of results (such as a brand type with an audience type), or a profile on a set of axes. Results and readings are worked out by the brain, never by the AI.
- Each quiz taken is a restricted `quiz-result` entry, filed under its quiz, with the questions and answers as the taker saw them and the results as shown. Later edits to the quiz do not change it.
- A quiz with a `report` block has a report written from each result, by the block's `instructions`: your own method for the report, in your own words. Each report is kept on its result, and is emailed to a taker who left an address, without your reading it first; their reply reaches the address on your profile. A result taken before the quiz had a report offers **Send report** in the Inbox. Such a quiz sends each result's answers, never the taker's name or email, to the brain's AI provider.
- A quiz may ask for `name` and `email`. A result whose taker left an email is a to-do in the Studio Inbox under **Quiz results**; every result is listed in Studio, by quiz.

## Forms

A `form` entry (from the `form` capability, in the `site` bundle) defines a public form on the site. Its frontmatter is the definition, its body the introduction and its id the form's. The package that owns the form's `target` type serves it, so a form needs a target add-on such as `contact` or `quiz`.

```markdown
---
target: contact-request
path: /work-with-us
title: Work with us
submitLabel: Send
steps:
  - title: You
    fields:
      - { kind: text, id: name, label: Name, required: true, maxLength: 120 }
      - { kind: email, id: email, label: Email, required: true }
  - title: Your plans
    fields:
      - kind: longText
        id: message
        label: What do you have in mind?
        required: true
thanks:
  title: Thank you
  body: We will be in touch.
---

Tell us what you have in mind.
```

- A form without a `path` is served at `/forms/<id>`; its thanks page is `<path>/thanks`.
- Field kinds are `text`, `email`, `longText`, `choice` (radio buttons) and `choices` (checkboxes, with an optional `max`).
- `notify` controls whether a submission emails the owner. Admission limits belong to the add-on that serves the form (its `intake` settings in `brain.yaml`), not to the form.
- A form takes up to 100 submissions an hour, of which one network can send 25, and up to 1,000 page views, of which one network can make 250. Past that, a visitor is asked to wait while others can still use the form. For a class or an event where many people answer over one connection, raise `networkSubmissions` under the add-on's `intake.admission`. Behind a proxy other than Cloudflare, set [`http.proxy`](../packages/brain-cli/docs/brain-yaml-reference.md) to match it. Until then the brain cannot tell visitors apart: only the limits for the whole site hold, and [it warns](../packages/brain-cli/docs/deployment-guide.md#proxy-in-front).
- A form's language version, `form/<id>.<lang>.yaml` next to it, serves the form in that language at `/<lang>/<path>`. Copy may name the site's owner as `{owner}`.
- A form added or changed in Studio is served without a restart, and its pages are built with the site.

A definition the engine would not run is refused when it is saved. See the [Entity Types Reference](./entity-types-reference.md#site-forms) for the field list.

## Related docs

- [Studio](./studio.md)
- [brain.yaml Reference](../packages/brain-cli/docs/brain-yaml-reference.md)
- [ATProto Lexicons](./atproto-lexicons.md)
- [Content Management](./content-management.md)
