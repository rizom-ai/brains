# @brains/calendar

The brain's calendar: events kept as `event` records, a Calendar page in Studio, an iCalendar feed other calendars subscribe to, calendars followed from elsewhere, and a Google Calendar connection. The user guide is [docs/calendar.md](../../docs/calendar.md).

## How it works

- **Events.** `src/entity` declares the `event` type. A start is an instant with its offset; an all-day event starts at midnight UTC of its day; a repeating event carries an RFC 5545 rule and the IANA zone its clock time follows. An event is restricted, shared or, only when asked for, public: the type's `defaultVisibility` is `restricted`, so every way of making one starts there.
- **Reading.** `calendar_list` expands repeating events over the asked days (`src/occurrences.ts`, with `ical.js`) and merges the brain's events with the other calendars (`src/agenda.ts`). Members read the brain's events at their visibility; the other calendars are Admin-only.
- **Planning.** `calendar_act` `add` and `reschedule` take a day and clock times and work out the offsets (`src/planning.ts`).
- **The feed.** `GET /calendar/feed/<token>.ics` serves iCalendar text (`src/ics-write.ts`) for one of two capability addresses: every event, or the shared ones. Tokens are kept as hashes in runtime state and can be replaced. `GET /calendar/public.ics` serves the public events to anyone.
- **Public events.** The `events` data source (`@brains/calendar:events`, `src/public-events.ts`) hands a site the public events: upcoming and previous, a repeating event once.
- **Followed calendars.** An iCalendar address is read over HTTPS through the safe public fetch, parsed (`src/ics-read.ts`) and kept as a snapshot in runtime state, never as records. The address is sealed when the brain has an encryption key.
- **Google Calendar.** `src/google` holds the OAuth client, the Calendar API calls and the sync. The app's client ID and secret are an owner connection under Studio's Connections; the Anchor's tokens are in their account settings. A sync copies the brain's events to the Anchor's primary calendar, marked with private extended properties (`brainEvent`, `brainHash`), and reads everything else as a calendar the brain shows.
- **Refreshing.** One interval timer (`refreshMinutes`) reads the followed calendars and syncs Google; `calendar_act` `refresh` does it now.

## Configuration

```yaml
add:
  - calendar
plugins:
  calendar:
    timezone: Europe/Amsterdam
    refreshMinutes: 30
```

## Tests

`bun test` in this package. Google is a stand-in (`test/fake-google.ts`); nothing reaches the network.
