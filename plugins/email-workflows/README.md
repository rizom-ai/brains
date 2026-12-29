# @brains/email-workflows

Safe derived mailbox attention for brain instances.

`email-workflows` answers "what arrived and needs me?" without copying the mailbox into Brain storage. Every message the model does not call spam becomes a restricted derived `mail-item`, bulk and automated mail are kept at low priority outside the default Inbox, and the original message stays exclusively in the mailbox.

The capability is explicit opt-in. It is a declarative service the canonical brain composes as the `email-workflows` capability, under the plugin id `email-workflows`, with its `mail-item` type installed as `mail-item`. The package retains a tested reply-drafting and confirmed-delivery backend, but does not compose its entity, follow-up, prompt, or workspace while that product surface is dormant. The package enters the canonical catalog but no fixed bundle, and `brain init` never emits it.

## What it does

- answers the at-least-once `email:inbound` contract (`inboundEmailContract`) sent by `interfaces/email`
- classifies each message with one structured model call into a `mail-item`; the model discards spam only
- files automated mail (notices a machine sent) as a `mail-item` without a model call
- marks bulk mail (`List-Unsubscribe`, `List-Id`, or `Precedence: bulk|list|junk`) and stores it with priority `low` and no reply needed, keeping its category
- owns acknowledgement of raw inbound mail, so a failure holds the mailbox cursor rather than losing a message
- registers a `mail-items` inbox source for `@brains/unified-inbox`, with source-scoped
  category, mail-priority, and needs-reply facets for workspace and headless filtering
- offers two decisive Inbox exits: **Done** records completed work as handled, while
  **Dismiss** archives an item that needs no work; review is implicit when opening an item
- retains reviewed, handled, and archived records in the standard **Mail Items** Studio
  collection and through the status-aware `email_triage_list` tool
- reads the original through the email interface's private locator-backed IMAP operation,
  renders bounded plain text with `no-store`, and releases source bytes after each request
- exposes no active reply-draft entity, Inbox follow-up, Studio workspace, or sending control

## The mailbox stays canonical

Brain never persists the body, HTML, exact subject, raw addresses, recipients, headers, attachments, or raw `Message-ID`. The inbound contract carries an opaque, transport-owned `sourceRef`; the email interface privately maps it to mailbox, UIDVALIDITY, and UID before publication. Permission-checked Inbox detail and discussion resolve that locator on demand with bounded reads. Reading remains a mailbox operation, and unavailable, expired, or mismatched locators fail closed with no provider detail.

Observability holds to the same line. Logs never contain source bodies, exact subjects, addresses, model prompts, model output, credentials, mailbox names, or transport exception messages. Fixed operation messages may carry only a derived item ID or count.

## `mail-item` entity

Every item has `restricted` visibility. The markdown body is only the concise derived summary.

The file keeps the full header below; metadata indexes only its routing fields (title, category, priority, status, needs-reply, received time) and the thread position under `source`. That is a deliberate exception to the usual declared-type pattern, where metadata is the frontmatter: the source locator, sender label, organization and requested actions stay out of metadata, so no address or sender detail is indexed. A read hands back the whole document, and a write keeps the header once, in the document's order.

```ts
const mailCategorySchema = z.enum([
  "opportunity",
  "recruiting",
  "work",
  "administrative",
  "personal",
]);

type MailPriority = "high" | "normal" | "low";
type MailStatus = "new" | "reviewed" | "handled" | "archived";

interface MailItemFrontmatter {
  title: string;
  category: MailCategory | null;
  priority: MailPriority;
  status: MailStatus;
  needsReply: boolean;
  bulk?: boolean; // stated only on bulk mail
  automated?: boolean; // stated only on automated mail
  receivedAt: string;

  source: {
    ref: string;
    threadKey?: string;
    threadOrdinal?: number;
    personId?: string;
  };

  organization?: string;
  requestedActions: string[];
}
```

The entity ID derives from the hashed message identifier, so replay is idempotent: an existing item acknowledges without filtering or another model call.

Thread position is assigned without reading mailbox content. A restartable coordinator
indexes `threadKey` and `threadOrdinal`, migrates legacy items in received-time/ID order,
and keeps the Inbox label hidden until a final exclusive catch-up commits its ready
marker. Once ready, new arrivals take the next indexed ordinal under a per-thread lock.
Directory export/import preserves the nested `source.threadOrdinal`; the UI deliberately
says **message N in thread**, never an unstable total.

## Classification

Categories are routing decisions, not message forms: `opportunity` for prospective commercial or collaboration work, `recruiting` for employment and hiring, `work` for existing professional/project/client/support correspondence, `administrative` for finance/legal/security/scheduling/account operations and their automated notices, and `personal` for non-work relationships.

A normal projection always carries one category. `null` is reserved for the system-authored poison fallback and is never a model choice.

Bulk mail is kept, not discarded: calls and open rounds often arrive by newsletter. Any one of `List-Unsubscribe`, `List-Id`, or a `Precedence` of `bulk`, `list` or `junk` marks a message as bulk. It is classified like any other, then stored with priority `low`, `needsReply: false` and `bulk: true` whatever the model said, while its category stands, so an `opportunity` by newsletter is still one. Bulk items stay out of the `mail-items` Inbox source and out of `email_triage_list` unless it is asked for `bulk: true`. A sender named `noreply` or an automatic-submission header does not mark mail as bulk; it marks it automated.

Automated mail is filed without a model call: notices such as package releases, receipts and alerts arrive one per event and would each cost a classification. Any one of an `Auto-Submitted` header other than `no`, an `X-Auto-Response-Suppress` header, a sender local part that names a machine (`noreply`, `no-reply`, `do-not-reply`, `donotreply`, `mailer-daemon`, `postmaster`, `notifications`, `notification`), or a sender listed in `automatedSenders` marks a message as automated. It is stored as `administrative`, priority `low`, `needsReply: false` and `automated: true`, titled and summarized by its sender label alone ("Automated email from npm · npmjs.com"); no part of its subject is stored. Automated items stay out of the `mail-items` Inbox source and out of `email_triage_list` unless it is asked for `automated: true`; spam among them is not dropped, since no model reads them. Automated mail is checked before bulk: an automated notice sent with list headers is filed as automated, not classified.

Classification delimits the email as untrusted source material and does not create a conversation. A later explicit **Discuss in chat** request may resolve the same source transiently for an authenticated agent turn without copying it into conversation storage. The editable `email-workflows:classification` prompt supplies the routing rubric and may tune prioritization, but cannot expand the enum; the safety envelope, output schema, untrusted-source boundaries, and persistence validator are code-owned.

## Acknowledgement and poison handling

Triage is the sole acknowledgement owner for raw inbound mail:

- a deterministic discard acknowledges immediately
- meaningful mail acknowledges only after its derived record is durable
- only a database failure returns an unacknowledged result, so the mailbox cursor retries

Every inbound request resolves in bounded time. Each classification attempt has a 60-second limit, after which its model call is aborted and abandoned. Up to three attempts run inside the one request, with a short backoff between them. When they are spent, triage persists a safe high-priority `category=null` fallback titled "Unclassified email", containing no source content and directing the operator to the mailbox, and acknowledges. A failing classification therefore never delays the next email. Only a database failure holds the cursor, because then nothing durable stands for the email; on replay the email is classified again.

## Dormant reply backend

The package retains the source-backed reply operator, revisioned entity schema, threading rules, explicit confirmation boundary, and revision-scoped delivery idempotency as tested source code. They are not part of `emailWorkflows()` runtime composition: the factory does not install the reply entity, and the service does not resolve its prompt or register its operator, follow-up, or workspace. Existing draft files remain untouched but are not exposed through Studio.

Re-enabling reply drafting requires a separate product decision covering its destination, UI, existing revisions, and runtime migration. There is deliberately no configuration flag that exposes the unfinished surface.

## Tools

| Tool                | Purpose                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email_triage_list` | list items with combined category, priority, status, `needsReply`, `bulk` and `automated` filters; bulk mail only with `bulk: true`, automated mail only with `automated: true` |

It is a direct MCP tool, not one the brain's agent carries: the agent reads new mail with
`unified-inbox_list` and older, bulk and automated mail with `system_list`.

Ordinary entity operations use `system_get`, `system_update`, and `system_delete`.
New mail is operated through the shared Inbox; the **Mail Items** collection remains the
chronological history and direct correction surface.

## Configuration

```yaml
add: [email-workflows]
```

One option, `automatedSenders`, lists senders whose mail is automated whatever its headers: a full address, or a bare domain that also covers its subdomains. It is the reliable hook for a notifier that sends no automation header. Default: none.

```yaml
plugins:
  email-workflows:
    automatedSenders: [npmjs.com, alerts@bank.example]
```

To also install the shared live aggregation DataSource and digest participation:

```yaml
add: [email-workflows, unified-inbox]
```

The existing `plugins.email.imap` block remains the source transport configuration. Triage does not enable IMAP. Outbound Email configuration is not required because this package currently registers no sending surface.

## Scope

Lead creation, semantic consolidation, and merge/split belong to lead management. Opportunity scoring and ranking belong to the priority engine. Cross-source ordering, shared operator surfaces, confirmation routing, and digest behavior are owned by `@brains/unified-inbox`. Attachments, full mailbox search, automatic or scheduled sending, follow-up sequences, and non-email intake are out of scope.
