# @brains/calendar

## 0.2.0-alpha.1208

### Patch Changes

- Updated dependencies [[`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee)]:
  - @brains/utils@0.2.0-alpha.1208
  - @brains/sdk@0.2.0-alpha.1208
  - @brains/contracts@0.2.0-alpha.1208

## 0.2.0-alpha.1207

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1207
  - @brains/contracts@0.2.0-alpha.1207
  - @brains/utils@0.2.0-alpha.1207

## 0.2.0-alpha.1206

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1206
  - @brains/contracts@0.2.0-alpha.1206
  - @brains/utils@0.2.0-alpha.1206

## 0.2.0-alpha.1205

### Patch Changes

- Updated dependencies [[`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63)]:
  - @brains/contracts@0.2.0-alpha.1205
  - @brains/sdk@0.2.0-alpha.1205
  - @brains/utils@0.2.0-alpha.1205

## 0.2.0-alpha.1204

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1204
  - @brains/contracts@0.2.0-alpha.1204
  - @brains/utils@0.2.0-alpha.1204

## 0.2.0-alpha.1203

### Patch Changes

- [#1942](https://github.com/rizom-ai/brains/pull/1942) [`c57e7d0`](https://github.com/rizom-ai/brains/commit/c57e7d047fda0ba924b0cba389a2073551b97c15) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An event can be public. A site lists the brain's public events through the `@brains/calendar:events` data source, and anyone can subscribe to them at `/calendar/public.ics`. An event can carry `dateLabel`, how its date reads while it is not fixed. `calendar_act` `add` takes `visibility` in place of `shared`.

- [#1931](https://github.com/rizom-ai/brains/pull/1931) [`b3754f4`](https://github.com/rizom-ai/brains/commit/b3754f40bb93ef43a9eb93f815253ded8aa85ea4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can keep a calendar with the `calendar` add-on. Events are records, shown on a Calendar page in Studio as a month with each event on its day. Other calendars subscribe to the brain's events by an address, the brain follows calendars kept elsewhere, and the Anchor can connect Google Calendar so each shows the other's events.
- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1203
  - @brains/contracts@0.2.0-alpha.1203
  - @brains/utils@0.2.0-alpha.1203
