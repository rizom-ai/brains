# @brains/hacker-news

Hacker News as a source for `@brains/discussions`: stories and comments that link to the brain's domains, brought into the Inbox with their points and comment counts, and their newest comments shown when a thread is opened.

## How it works

The plugin reads Hacker News through Algolia's HN Search API (`hn.algolia.com/api/v1`), which needs no key. HN has no API for posting, so replying stays on Hacker News.

Every check (every 15 minutes by default):

1. **Search.** For each watched domain, stories whose link names it and comments that mention it, newer than the last check. A match counts only when the link's host is the domain or a subdomain of it, so `notpaperstage.tech` or `paperstage.tech.example.com` do not match `paperstage.tech`. A comment's match brings in the story it belongs to.
2. **Read.** Each thread that is due is read whole: new ones and threads younger than a week on every check, threads up to four weeks old once a day, older ones not at all.
3. **Hand over.** A thread whose title, points or comments changed is handed to the discussions owner. One that is not acknowledged is handed over again next time.

The search position and the threads found are kept in runtime state; the position advances only when every search succeeded, and each search reaches back an hour to catch late indexing.

When the discussions owner opens a thread, the plugin answers with its newest comments as plain text, deleted comments left out.

## Configuration

The plugin is in the catalog but in no bundle. It watches the brain's own domain, plus any listed:

```yaml
add:
  - discussions
  - hacker-news
plugins:
  hacker-news:
    domains: [paperstage.tech, rizom.ai]
    intervalMinutes: 15
```

`intervalMinutes` is between 5 and 1440. Without a brain domain and without `domains`, the plugin checks nothing and logs a warning; it still answers for threads already kept.
