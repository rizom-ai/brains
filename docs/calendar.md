# Calendar

The calendar keeps the brain's events as records, shows them in Studio beside calendars kept elsewhere, and gives other calendars an address to follow. It is the `calendar` add-on and belongs to no bundle.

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

## Events

An event is an [`event`](./entity-types-reference.md#event) record: a title, a start, and optionally an end, a time zone, a place, a link and a rule for repeating. The body holds its notes. Events are **Restricted** (the owner's) or **Shared** (the team's), never public.

- In Studio, **Home → Calendar** opens on a month as a calendar, each event on its day. The links above the calendar go to the month before and after. Choosing an event opens it: the record of one the brain keeps, or the page of one from a followed calendar. The **List** tab has the same days as a list with each event's details, and the **Setup** tab, for Admins, has the calendars the brain follows, the Google Calendar connection and the addresses that show its events elsewhere. Admins add an event with **Add event**.
- In chat, ask the brain to plan, move or list events. It uses `calendar_act` (`add`, `reschedule`) and `calendar_list`, and works out time zone offsets itself.
- A repeating event keeps its clock time when the clocks change.
- Members see shared events. Admins also see the calendars the brain follows.

## Show the brain's events in another calendar

Under **Show these events elsewhere**, the Calendar page's **Setup** tab gives two addresses in iCalendar format:

- **Every event**: the owner's events and the team's.
- **The team's events**: only what is shared.

Subscribe Google Calendar (**Other calendars → From URL**), Apple Calendar or Outlook to an address. Whoever has an address can read those events, so share it like a password. **Replace the addresses** issues new ones, and calendars that follow the old ones stop updating. The calendar that subscribes decides how often it looks; Google Calendar can take several hours.

## Follow another calendar

**Follow a calendar**, on the **Setup** tab, takes any calendar's iCalendar address, starting with `https://` or `webcal://`. In Google Calendar it is under **Settings → the calendar → Secret address in iCal format**. The brain reads the address on its schedule and when you choose **Read again now**. A followed calendar's events are shown, not stored as records. If an address cannot be read, the brain keeps showing what it last held and says so.

## Connect Google Calendar

The Google connection copies the brain's events to the Anchor's Google Calendar and shows the Anchor's Google events in the brain.

1. In the Google Cloud console, enable the Google Calendar API and create an OAuth client of the type **Web application**. Add the redirect URI that Studio shows under **Brain → Connections → Google Calendar**. While the app is in testing, add the Anchor's Google account as a test user.
2. An Admin saves the client ID and secret under **Brain → Connections → Google Calendar**. This needs `BRAIN_ENCRYPTION_KEY`.
3. The Anchor chooses **Connect Google Calendar** on the Calendar page's **Setup** tab and consents. The brain asks for access to events only.

What happens after that:

- Each of the brain's events is copied to the Anchor's primary Google calendar and marked as the brain's. A changed event is rewritten, and a deleted or cancelled one is removed, on the next refresh.
- Everything else in that Google calendar shows in the brain as **Google Calendar**, to Admins only. The brain never changes or deletes those events.
- A change made in Google to one of the brain's copies is not brought back, and is overwritten when the brain's event next changes.
- If Google cannot be reached, the brain keeps what it last read and says so. If Google stops honoring the connection, the Calendar page asks the Anchor to connect again.
- **Disconnect Google Calendar** forgets the tokens. The copies already in Google stay there.
