---
"@brains/calendar": patch
"@brains/linkedin-publishing": patch
"@brains/linkedin-oauth": patch
"@brains/plugins": patch
"@brains/core": patch
"@brains/chat": patch
"@brains/web-chat": patch
"@rizom/brain": patch
---

Connections and chats that change while the brain is busy with them no longer undo each other.

- Google Calendar: connecting again while an older sync is still running keeps the new connection. After you disconnect, a sync that was still running no longer stores a renewed token. Two syncs asked for at the same time copy a new event to Google once.
- Followed calendars: when you stop following a calendar and follow another one under the same name, a slow read of the old one no longer replaces the new one's events.
- LinkedIn posting: when an Admin replaces the LinkedIn app while the Anchor is connecting, the connection fails and asks to connect again. Before, it said it was connected and posting failed.
- Slack and Matrix: when a changed connection cannot start and the settings from before cannot start either, the brain keeps trying those. Before, the bot stayed silent until someone resumed it or the brain restarted.
- Chats answered at the same time: a finished job's message waits for the answer in its own chat only. Before, the first answer to finish sent the messages of the other chats too early, and a chat nobody was being answered in had to wait.
