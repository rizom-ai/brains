const KB = 1024;
const MB = 1024 * 1024;

export interface BodyLimit {
  /** The largest body a client may rightly send. */
  largest: string;
  /** The route's own `maxBodyBytes`; without one it has the host's default. */
  maxBodyBytes?: number;
}

const byDefault = (largest: string): BodyLimit => ({ largest });
const allowed = (maxBodyBytes: number, largest: string): BodyLimit => ({
  largest,
  maxBodyBytes,
});

const settings = byDefault("a settings form: addresses, names and keys");
const signIn = byDefault("a few sign-in fields or one passkey answer");
const ids = byDefault("ids and short fields");
const drawing = byDefault("a prompt of 300 characters, ids and a style");
const homeserver = allowed(
  128 * MB,
  "a media upload; Tuwunel's own limit is 24 MiB unless it is set higher. It streams through, except a sign-in, which is read up to 64 KB",
);
const davXml = byDefault("a small XML document, or none");

/**
 * Every route that accepts a request body, and why its limit is enough. A
 * route is here by decision: `request-body-limits.test.ts` fails for one that
 * is not, so a new route cannot take the host's 1 MB without anyone asking
 * whether what it is sent fits.
 *
 * A limit counts bytes: a character is up to three, and JSON escapes quotes
 * and line breaks to two.
 */
export const REQUEST_BODY_LIMITS: Record<string, BodyLimit> = {
  // Sign-in, accounts and administration
  "POST /auth/account/mutations": ids,
  "POST /auth/account/passkeys/options": signIn,
  "POST /auth/account/passkeys/verify": signIn,
  "POST /auth/account/plugin-settings": settings,
  "POST /auth/admin/mutations": ids,
  "POST /auth/admin/reconciliation": byDefault("ten identity claims"),
  "POST /auth/brain-sign-in/start": signIn,
  "POST /authorize": signIn,
  "POST /logout": signIn,
  "POST /register": byDefault("an OAuth client's metadata"),
  "POST /revoke": signIn,
  "POST /token": signIn,
  "POST /userinfo": signIn,
  "POST /webauthn/auth/options": signIn,
  "POST /webauthn/auth/verify": signIn,
  "POST /webauthn/register/options": signIn,
  "POST /webauthn/register/verify": signIn,

  // Connections and capabilities an owner sets
  "POST /api/capabilities/channel-pickup": settings,
  "POST /api/capabilities/faq-capture": settings,
  "POST /api/capabilities/publishing": settings,
  "POST /api/capabilities/topic-extraction": settings,
  "POST /api/connections/discord": settings,
  "POST /api/connections/git": settings,
  "POST /api/connections/google-calendar": settings,
  "POST /api/connections/linkedin-publishing": settings,
  "POST /api/connections/mail": settings,
  "POST /api/connections/matrix": settings,
  "POST /api/connections/newsletter": settings,
  "POST /api/connections/slack": settings,
  "POST /api/console/appearance": byDefault(
    "an introduction and ids; images are named, not sent",
  ),

  // Other systems
  "POST /a2a": allowed(2 * MB, "a request of another brain; the route's limit"),
  "POST /mcp": allowed(4 * MB, "a tool call; the MCP SDK reads as much"),
  "DELETE /mcp": byDefault("none: it ends a session"),
  "POST /api/webhooks/chat/discord": byDefault(
    "one interaction; files come as addresses",
  ),
  "POST /api/webhooks/chat/slack": byDefault(
    "one event of at most 40,000 characters; files come as addresses",
  ),
  "POST /oauth-broker/authorizations": ids,
  "POST /oauth-broker/grants/redeem": ids,
  "DELETE /_matrix*": homeserver,
  "POST /_matrix*": homeserver,
  "PUT /_matrix*": homeserver,
  "DELETE /_tuwunel*": homeserver,
  "POST /_tuwunel*": homeserver,
  "PUT /_tuwunel*": homeserver,

  // Forms on the site
  "POST /contact": byDefault("a form; its policy allows at most 256 KB"),
  "POST /_forms/contact": byDefault("a form; at most 256 KB"),
  "POST /_forms/quiz": byDefault("a form; at most 256 KB"),
  "POST /_forms/paperstage-claims": byDefault("a form; at most 256 KB"),
  "POST /_forms/paperstage-paste": byDefault("a form; at most 256 KB"),
  "POST /subscribe/confirm": byDefault("one token"),
  "POST /api/buttondown/subscribe": byDefault("an address and a name"),
  "POST /api/owner-newsletter/subscribe": byDefault("an address and a name"),
  "POST /api/resend/subscribe": byDefault("an address and a name"),

  // Paperstage: a visitor's file is read in the browser, and only its
  // outline is sent
  "POST /paperstage/answer": byDefault("one question"),
  "POST /paperstage/claim": byDefault("a form; at most 256 KB"),
  "POST /paperstage/draw": drawing,
  "POST /paperstage/draw/access": drawing,
  "POST /paperstage/draw/code": drawing,
  "POST /paperstage/edit": ids,
  "POST /paperstage/events": byDefault("one event; the route allows less"),
  "POST /paperstage/mine/made": byDefault("a hundred tokens"),
  "POST /paperstage/redraw": drawing,
  "POST /paperstage/save": byDefault("an outline of 60,000 characters"),
  "POST /paperstage/signin": signIn,
  "POST /paperstage/signin/code": signIn,
  "POST /paperstage/signout": signIn,
  "POST /paperstage/tidy": byDefault("an outline of 60,000 characters"),
  "POST /paperstage/waitlist": byDefault("an address"),
  "POST /paperstage/write": byDefault("a prompt of 600 characters"),
  "POST /write": byDefault("an outline in a form; at most 256 KB"),
  "POST /write/token": byDefault("none, or a few fields"),

  // Chat
  "POST /api/chat": allowed(
    32 * MB,
    "a whole conversation: some clients send up to 200 messages again each turn, with files of up to 2 MB written into them",
  ),
  "POST /api/agent/chat": allowed(4 * MB, "a message of a million characters"),
  "POST /api/agent/chat/confirm": ids,
  "POST /api/chat/actions": byDefault(
    "the name of an event; the answer is long",
  ),
  "POST /api/chat/context-sessions": ids,
  "POST /api/chat/continuity": byDefault(
    "an open entry of 250,000 characters: 750 KB when each takes three bytes",
  ),
  "POST /api/chat/guest": byDefault("one question; the route allows 20 KB"),
  "POST /api/chat/guest/session": byDefault("none, or a few fields"),
  "DELETE /api/chat/guest/sessions": byDefault("none"),
  "POST /api/chat/sessions": ids,
  "PUT /api/chat/sessions": ids,
  "DELETE /api/chat/sessions": byDefault("none"),
  "PUT /api/chat/sessions/archive": ids,
  "PUT /api/chat/sessions/sharing": byDefault("the ids of 200 people"),
  "POST /api/chat/uploads": allowed(
    50 * MB + 16 * KB,
    "a video of 50 MB, and the form around it",
  ),

  // Studio
  "POST /studio/api/ask-agent": byDefault("a selection of 8,000 characters"),
  "POST /studio/api/assist": byDefault("a selection of 8,000 characters"),
  "POST /studio/api/comments": byDefault("a comment of 5,000 characters"),
  "POST /studio/api/conflicts": ids,
  "POST /studio/api/destination": ids,
  "PUT /studio/api/document-details": byDefault("a title and one line"),
  "DELETE /studio/api/entities": ids,
  "POST /studio/api/entities": allowed(16 * MB, "an entry of 5 MB, escaped"),
  "PUT /studio/api/entities": allowed(16 * MB, "an entry of 5 MB, escaped"),
  "POST /studio/api/form-file": allowed(
    16 * MB,
    "a file of 200,000 characters, and the form's table: up to 1,000 rows of texts",
  ),
  "POST /studio/api/form-trial": allowed(
    16 * MB,
    "a form's whole draft, as a save carries it, and the answers",
  ),
  "PUT /studio/api/image-details": byDefault("a title and alt text"),
  "POST /studio/api/project-carrier": ids,
  "POST /studio/api/push": byDefault("a browser's push subscription"),
  "POST /studio/api/record-sharing": ids,
  "POST /studio/api/refine": byDefault("51 ids and 2,000 characters"),
  "POST /studio/api/related-entries": byDefault("12,000 characters"),
  "POST /studio/api/room-activity": ids,
  "POST /studio/api/room-doors": ids,
  "POST /studio/api/room-files": allowed(
    24 * MB + 64 * KB,
    "a file of 24 MB, and the form around it",
  ),
  "POST /studio/api/room-invitation": ids,
  "POST /studio/api/room-leave": ids,
  "POST /studio/api/room-messages": byDefault("a message of 20,000 characters"),
  "POST /studio/api/room-missed": ids,
  "POST /studio/api/room-people": byDefault("the ids of 200 people"),
  "POST /studio/api/room-pickup": ids,
  "POST /studio/api/room-seen": ids,
  "POST /studio/api/room-withdraw": ids,
  "POST /studio/api/rooms": byDefault("the ids of 200 people"),
  "POST /studio/api/shared-chat": byDefault("a question of 1,500 characters"),
  "POST /studio/api/shared-search": byDefault("a query of 200 characters"),
  "PUT /studio/api/translations": allowed(16 * MB, "an entry of 5 MB, escaped"),
  "POST /studio/api/upload": allowed(
    25 * MB + 64 * KB,
    "a file of 25 MB, and the form around it",
  ),
  "POST /studio/api/workspace": byDefault(
    "one action; the longest text is a mail reply of 20,000 characters",
  ),

  // The brain as a drive
  "PUT /dav*": allowed(
    128 * MB,
    "a file; the drive refuses an oversized one itself, to keep the stored one from the removal a client may send next",
  ),
  "POST /dav*": byDefault("a question or an answer; the route allows 64 KB"),
  "COPY /dav*": davXml,
  "DELETE /dav*": davXml,
  "LOCK /dav*": davXml,
  "MKCOL /dav*": davXml,
  "MOVE /dav*": davXml,
  "PROPFIND /dav*": davXml,
  "PROPPATCH /dav*": davXml,
  "UNLOCK /dav*": davXml,
};
