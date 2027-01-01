# Calendar

The calendar shows everything in the brain that has a day on one page in Studio: its events, the calendars it follows, and the deadlines of its tasks, opportunities, milestones and assignments. It also gives other calendars an address to follow the brain's events. It is the `calendar` add-on and belongs to no bundle.

## Enable

```yaml
add:
  - calendar
plugins:
  calendar:
    timezone: Europe/Amsterdam
    refreshMinutes: 30
```

- `timezone` is the IANA zone in which days and clock times are read and shown. It defaults to `UTC`.
- `refreshMinutes` is how often the brain reads the calendars it follows and brings Google Calendar in step, from 5 to 1440. It defaults to 30.

The calendar test app (`packages/brain-cli/test-apps/calendar`) is a working example.

## One page

In Studio, **Work → Calendar** opens on a month, each event and deadline on its day. The buttons above it go to the month before and after.

- **Month** and **List** are two ways to see the same days. A month shows three things on a day and says how many more there are; choose **+2 more** to see the whole day. The list has each event's details.
- **Everything**, **Events** and **Deadlines** choose what you see. Your choice stays when you go to another month.
- **Setup**, for Admins, has the calendars the brain follows, the Google Calendar connection and the addresses that show its events elsewhere.
- On a phone a day shows a dot for each event and a square for each deadline. Tap a day to see them under the calendar, and tap one to open it.
- A project has its own Calendar, with the events and deadlines that belong to it.
- **Ask** beside the page is about what it shows: "Which deadline comes first?", "What is overdue?".

## Deadlines

The brain finds these by itself. There is nothing to add:

| Entry       | What the calendar shows                                                           |
| ----------- | --------------------------------------------------------------------------------- |
| Card        | when it is **Due**, until it is done or dropped                                   |
| Opportunity | its **Deadline** while it is open, and the day of the **Decision** once submitted |
| Milestone   | its target, until it is reached                                                   |
| Assignment  | when it is **Due**, until it is completed or cancelled                            |

- Choosing one opens the entry on its own page. When its date changes, the calendar follows, for everyone who has it open.
- A deadline that has passed while the entry is still open is marked **Overdue**.
- You see a deadline when you may read its entry. An opportunity is for Admins unless it is shared, and so are its dates. A task kept for a group is on the calendar of that group's members only.
- Deadlines stay in the brain. They are never in the addresses other calendars follow, on the site or in Google Calendar.

A plugin can put dates of its own type of entry on the calendar. See [`dates`](./public-release/AUTHORING_API_0.2.md).

## Events

An event is an [`event`](./entity-types-reference.md#event) record: a title, a start, and optionally an end, a time zone, a place, a link and a rule for repeating. The body holds its notes. An event is **Restricted** (the owner's) unless you say otherwise: **Shared** makes it the team's, and **Public** lets anyone see it. The brain never makes an event public by itself, however it is made: on the Calendar page, in the editor, in chat, from the drive or from an imported file that doesn't say who reads it. Someone who can't make an entry Restricted makes it Shared instead. A public event's file says `visibility: public`.

- Choosing an event the brain keeps opens it beside the month, with when and where it is and its notes; one from a followed calendar opens its own page. Admins add an event with **Add event**.
- An Admin changes an open event with **Edit event**, calls it off with **Cancel event** and puts it back with **Put back on**. A cancelled event stays in the calendar, marked as such. **Open in editor** opens the whole record, with who can read it. Everyone who has the event open sees a change as it is made. See [One page for you, others and the brain](./studio.md#one-page).
- An event planned in another time zone shows its own times, and those on this calendar.
- In chat, or with **Ask** beside the month or an open event, ask the brain to plan, move, change, call off or list events. It uses `calendar_act` (`add`, `reschedule`, `reword` for the title and notes, `details` for the rest) and `calendar_list`, which reads between two moments or a whole `month`, and works out time zone offsets itself.
- To cancel one occurrence rather than the whole series, read the event by id with `calendar_list`. Send `details` with the complete `excludedDates` list including the new day, and `open.revision` as `addExclusionsRevision`. To put a skipped occurrence back, remove that date and pass `open.revision` as `removeExclusionsRevision` instead. Make additions and removals separately. If the event has changed, read it again and rebuild the list from the current skipped days.
- A repeating event keeps its clock time when the clocks change.
- A rule for repeating that gives no dates is refused when the event is saved, with what is wrong with it. An event that already has such a rule is shown on its first day only, and the page names it until you correct the rule or call the event off.
- Members see shared events. Admins also see the calendars the brain follows.

## Show the brain's events in another calendar

Under **Show these events elsewhere**, the Calendar page's **Setup** gives three addresses in iCalendar format:

- **Every event**: the owner's events, the team's and the public ones.
- **The team's events**: what is shared or public.
- **Public events**: only what is public, at `/calendar/public.ics`.

Subscribe Google Calendar (**Other calendars → From URL**), Apple Calendar or Outlook to an address. Whoever has one of the first two can read those events, so share it like a password. **Replace the addresses** issues new ones for those two, and calendars that follow the old ones stop updating. The public address is the same for everyone and does not change. The calendar that subscribes decides how often it looks; Google Calendar can take several hours.

## Show public events on the site

A site lists the brain's public events through the `@brains/calendar:events` data source: what is planned or under way, soonest first, and what has been, newest first. A repeating event is listed once, at the next time it happens.

- Make an event public when you add it (**Who sees it → Anyone**), or change its visibility on its record.
- For a date that is not fixed yet, fill in **Date as the site words it**, such as "Early February 2027". The site shows that phrase in place of the day. The calendar still needs a start, so pick the earliest likely day.
- The site shows the event's title, its day and clock times, its place, the first paragraph of its notes, and its link.
- A site is built pages: an event moves from upcoming to previous the next time the site is built.

rizom.ai lists them on its activities page. Other sites do not list events yet.

## Follow another calendar

**Follow a calendar**, under **Setup**, takes any calendar's iCalendar address, starting with `https://` or `webcal://`. In Google Calendar it is under **Settings → the calendar → Secret address in iCal format**. The brain reads the address on its schedule and when you choose **Read again now**. A followed calendar's events are shown, not stored as records. If an address cannot be read, the brain keeps showing what it last held and says so. An event in it that cannot be read, or whose rule for repeating gives no dates, is left out, and the Calendar page names it.

## Connect Google Calendar

The Google connection copies the brain's events to the Anchor's Google Calendar and shows the Anchor's Google events in the brain.

1. In the Google Cloud console, enable the Google Calendar API and create an OAuth client of the type **Web application**. Add the redirect URI that Studio shows under **Settings → Connections → Google Calendar**. While the app is in testing, add the Anchor's Google account as a test user.
2. An Admin saves the client ID and secret under **Settings → Connections → Google Calendar**. This needs `BRAIN_ENCRYPTION_KEY`.
3. The Anchor chooses **Connect Google Calendar** under **Setup** on the Calendar page and consents. The brain asks for access to events only.

What happens after that:

- Each of the brain's events is copied to the Anchor's primary Google calendar and marked as the brain's. A changed event is rewritten, and a deleted or cancelled one is removed, on the next refresh.
- Everything else in that Google calendar shows in the brain as **Google Calendar**, to Admins only. The brain never changes or deletes those events.
- A change made in Google to one of the brain's copies is not brought back, and is overwritten when the brain's event next changes.
- If Google cannot be reached, the brain keeps what it last read and says so. If Google stops honoring the connection, the Calendar page asks the Anchor to connect again.
- **Disconnect Google Calendar** forgets the tokens. The copies already in Google stay there.
