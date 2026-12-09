# @brains/discussions

Discussions of the brain's work elsewhere. When a thread on another site links to one of the brain's domains, it appears in the Anchor's Inbox: where it is, its title, points and comment count, and what is new since the Anchor last looked.

## How it works

The package knows no platform. Sources find threads and hand them over on the `discussion:observed` bus contract (`@brains/contracts`); `@brains/hacker-news` is the first source.

- **Kept:** each thread is a restricted `discussion` entity, stored as a YAML file of its fields and kept out of search, embeddings and projections. A thread is identified by its source and its id there (`hacker-news-46000001`). A source hands a thread over again when it changes; the stored fields follow, and what the Anchor saw or dismissed stays.
- **Listed:** the **Discussions** Inbox source lists a thread while it is new or has comments the Anchor has not seen, newest activity first. **Done** quiets it until more comments arrive; **Dismiss** quiets it for good.
- **Read:** comments are never stored. Opening a thread asks every source on the `discussion:detail` contract; the thread's own source answers with its newest twenty comments as plain text.

## Configuration

The package is in the catalog but in no bundle, and takes no configuration. Install it with a source:

```yaml
add:
  - discussions
  - hacker-news
```
