---
id: A61
theme: Shared team memory
title: Keep a calendar
canDo: Keep events as records, see each month as a calendar in Studio beside calendars followed from elsewhere, subscribe Google Calendar, Apple Calendar or Outlook to the brain's events, list public events on a site, and connect the Anchor's Google Calendar so each shows the other's events
feature: "`calendar` add-on: `event` records, an iCalendar feed, a public events data source for sites, followed iCalendar addresses, a Google Calendar connection and the Calendar page in Studio, where an event is opened and edited"
packages:
  - "@brains/calendar"
bundles: [add-on]
docs: [docs/calendar]
maturity: Pilot
note: opt-in; the Google Calendar connection is tested against a stand-in for Google and has not yet run against a Google account
checkedAt: 0.2.0-alpha.1255 # The global Calendar shortcut keeps setup and followed calendars available. The project month and list expand linked events only, excluding external feeds and setup. Page questions review: Ask with no event open is about the month shown, and `calendar_list` takes a month; events, the feed, followed calendars and the Google connection are unchanged. Entry changes review: an event opens beside the month, is edited or cancelled there, and follows changes by others and the brain; the feed, followed calendars and the Google connection are unchanged.
---
