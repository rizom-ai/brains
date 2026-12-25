/** How the agent reaches for the event type, as the agent is told. */
export const EVENT_INSTRUCTIONS: string = [
  "Event entities hold the brain's calendar: one record per event, with its notes as the body.",
  "To put an event in the calendar, call calendar_act with action add: the title, the day and the clock times as the user says them, and the calendar works out the instants. To move one, use action reschedule. Do not compute UTC offsets yourself.",
  "A repeating event is one record with recurrence, an iCalendar rule such as FREQ=WEEKLY;BYDAY=MO or FREQ=MONTHLY;BYMONTHDAY=1;COUNT=6. To drop one occurrence, add its day (YYYY-MM-DD) to the record's excludedDates with system_update.",
  "To call an event off, set cancelled true with system_update rather than deleting it: calendars that subscribe to the brain then show it as cancelled. Change a title, location, url or the notes with system_update too.",
  'To answer what is planned, when someone is free, or what happens on a day, read calendar_list with from and to: it lists each time an event happens, repeating ones included, together with the calendars the brain follows. system_list on "event" shows the records only.',
  'Only when calendar_act is not available, create one with system_create: entityType "event", visibility "restricted" (or "shared" for the whole team; never public), the title, the notes as content (with no notes, pass what the user asked as prompt instead), and fields start and, when known, end, allDay, timezone, location, url and recurrence. start and end are instants with their offset (2027-03-15T10:00:00+01:00); an all-day event has allDay true and starts at midnight UTC of its day (2027-05-04T00:00:00Z).',
].join(" ");
