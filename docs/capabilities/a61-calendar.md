---
id: A61
theme: Shared team memory
title: Keep a calendar
canDo: Keep events as records, see everything that has a day on one Calendar page in Studio, as a month or a list, with events, calendars followed from elsewhere and the deadlines of cards, opportunities, milestones and assignments, subscribe Google Calendar, Apple Calendar or Outlook to the brain's events, list public events on a site, and connect the Anchor's Google Calendar so each shows the other's events
feature: "`calendar` add-on: `event` records, an iCalendar feed, a public events data source for sites, followed iCalendar addresses, a Google Calendar connection and the Calendar page in Studio, where an event is opened and edited and a deadline opens its entry"
packages:
  - "@brains/calendar"
bundles: [add-on]
docs: [docs/calendar]
maturity: Pilot
note: opt-in; the Google Calendar connection is tested against a stand-in for Google and has not yet run against a Google account
checkedAt: 0.2.0-alpha.1322 # Repeat rule review: a rule that gives no dates is refused, or its event named, where it stopped the brain or closed the page; what the Calendar offers is unchanged. One place per page review: Calendar is a page of Work; what it offers is unchanged. Overlapping work review: connecting Google again, disconnecting or following another calendar during a sync is no longer undone by it; what the Calendar offers is unchanged. Skipped days review: skipping a day and putting one back each need the event's current revision, so an older copy of the event no longer undoes someone else's change. Tasks and Calendar opt into private presentation; month totals count occurrences and dated entries before preview limits. Tasks and menu review: the Calendar is under Home; what it shows is unchanged. Calendar page review: one page shows events and deadlines as a month or a list; events, the feed, followed calendars and the Google connection are unchanged, and a deadline enters none of them. The global Calendar shortcut keeps setup and followed calendars available. The project month and list expand linked events only, excluding external feeds and setup. Page questions review: Ask with no event open is about the month shown, and `calendar_list` takes a month; events, the feed, followed calendars and the Google connection are unchanged. Entry changes review: an event opens beside the month, is edited or cancelled there, and follows changes by others and the brain; the feed, followed calendars and the Google connection are unchanged.
---
