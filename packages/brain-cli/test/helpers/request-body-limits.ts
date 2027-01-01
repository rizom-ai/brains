const KB = 1024;
const MB = 1024 * 1024;

export interface BodyLimit {
  /** The largest body a client may rightly send. */
  largest: string;
  /** The most characters it holds, over all its fields, where they are bounded. */
  characters?: number;
  /** The route's own `maxBodyBytes`; without one it has the host's default. */
  maxBodyBytes?: number;
}

const byDefault = (largest: string): BodyLimit => ({ largest });
const allowed = (maxBodyBytes: number, largest: string): BodyLimit => ({
  largest,
  maxBodyBytes,
});

/**
 * A limit in characters is one in JavaScript's: UTF-16 units, as
 * `string.length` counts them. In JSON each takes at most six bytes:
 *
 * - `\u0001`, `\u00e9`: a control character always, and any character from a
 *   client that writes ASCII only: 6 bytes
 * - an emoji is two of them: `\ud83d\ude00` is 12 bytes, or 4 as UTF-8
 * - a Chinese character as UTF-8: 3 bytes; a line break, quote or backslash: 2
 *
 * So the host's 1 MB holds 174,762 characters however they are written, less
 * what the other fields take. The test holds every row to this.
 */
export const JSON_BYTES_PER_CHARACTER = 6;
/** Field names, ids, times and punctuation around the text. */
export const ENVELOPE_BYTES: number = 32 * KB;
const characters = (
  most: number,
  largest: string,
  maxBodyBytes?: number,
): BodyLimit => ({
  largest,
  characters: most,
  ...(maxBodyBytes === undefined ? {} : { maxBodyBytes }),
});

const settings = byDefault("a settings form: addresses, names and keys");
const signIn = byDefault("a few sign-in fields or one passkey answer");
const ids = byDefault("ids and short fields");
// 40 ids of 120, and 300 for the prompt: 5,100 x 6 = 31 KB
const drawing = characters(
  40 * 120 + 300,
  "a prompt of 300 characters, or 40 ids, and a style",
);
const entry = characters(5 * MB, "an entry of 5 MB as a file", 32 * MB);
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
 * A form on the site is not JSON but URL-encoded, and held to 256 KB by its
 * own policy, whatever it holds.
 */
export const REQUEST_BODY_LIMITS: Record<string, BodyLimit> = {
  // Sign-in, accounts and administration
  "POST /auth/account/mutations": ids,
  "POST /auth/account/passkeys/options": signIn,
  "POST /auth/account/passkeys/verify": signIn,
  "POST /auth/account/plugin-settings": settings,
  "POST /auth/admin/mutations": ids,
  // 10 x (2,000 + 2,000 + 200 + 64) = 42,640 x 6 = 250 KB
  "POST /auth/admin/reconciliation": characters(
    10 * (2_000 + 2_000 + 200 + 64),
    "ten identity claims",
  ),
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
  // (280 + ids) x 6 = a few KB
  "POST /api/console/appearance": characters(
    280 + 8 * 300,
    "an introduction and ids; images are named, not sent",
  ),

  // Other systems
  "POST /a2a": allowed(2 * MB, "a request of another brain; the route's limit"),
  "POST /mcp": allowed(4 * MB, "a tool call; the MCP SDK reads as much"),
  "DELETE /mcp": byDefault("none: it ends a session"),
  // A modal of 5 x 4,000, or the message a button is on, with its embeds and
  // attachments: under 50,000 x 6 = 293 KB
  "POST /api/webhooks/chat/discord": characters(
    50_000,
    "one interaction; files come as addresses",
  ),
  // Slack keeps 40,000 of a message, and sends it as text and as blocks; of an
  // edited one, also as it was: 4 x 40,000 = 160,000 x 6 = 938 KB, and 1 MB
  // leaves too little for the rest
  "POST /api/webhooks/chat/slack": characters(
    4 * 40_000,
    "one edited message of 40,000 characters; files come as addresses",
    4 * MB,
  ),
  "POST /oauth-broker/authorizations": ids,
  "POST /oauth-broker/grants/redeem": ids,
  "DELETE /_matrix*": homeserver,
  "POST /_matrix*": homeserver,
  "PUT /_matrix*": homeserver,
  "DELETE /_tuwunel/oidc*": homeserver,
  "DELETE /_tuwunel/sso*": homeserver,
  "POST /_tuwunel/oidc*": homeserver,
  "POST /_tuwunel/sso*": homeserver,
  "PUT /_tuwunel/oidc*": homeserver,
  "PUT /_tuwunel/sso*": homeserver,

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
  // (500 + 300 + 200) x 6 = 6 KB
  "POST /paperstage/answer": characters(1_000, "one question"),
  "POST /paperstage/claim": byDefault("a form; at most 256 KB"),
  "POST /paperstage/draw": drawing,
  "POST /paperstage/draw/access": drawing,
  "POST /paperstage/draw/code": drawing,
  "POST /paperstage/draw/verify": drawing,
  "POST /paperstage/edit": ids,
  "POST /paperstage/events": byDefault("one event; the route allows less"),
  // 100 x 64 x 6 = 38 KB
  "POST /paperstage/mine/made": characters(100 * 64, "a hundred tokens"),
  "POST /paperstage/redraw": drawing,
  // 60,000 x 6 = 352 KB
  "POST /paperstage/save": characters(
    60_000 + 128,
    "an outline of 60,000 characters",
  ),
  "POST /paperstage/signin": signIn,
  "POST /paperstage/signin/code": signIn,
  "POST /paperstage/signin/verify": signIn,
  "POST /paperstage/signout": signIn,
  "POST /paperstage/tidy": characters(
    60_000,
    "an outline of 60,000 characters",
  ),
  "POST /paperstage/waitlist": characters(254, "an address"),
  "POST /paperstage/write": characters(600, "a prompt of 600 characters"),
  "POST /write": byDefault("an outline in a form; at most 256 KB"),
  "POST /write/token": byDefault("none, or a few fields"),

  // Chat
  "POST /api/chat": allowed(
    32 * MB,
    "a whole conversation: some clients send up to 200 messages again each turn, with files of up to 2 MB written into them",
  ),
  // 1,000,000 x 6 = 5.7 MB
  "POST /api/agent/chat": characters(
    1_000_000,
    "a message of a million characters",
    8 * MB,
  ),
  "POST /api/agent/chat/confirm": ids,
  "POST /api/chat/actions": byDefault(
    "the name of an event; the answer is long",
  ),
  "POST /api/chat/context-sessions": ids,
  // 250,000 x 6 = 1.43 MB
  "POST /api/chat/continuity": characters(
    250_000,
    "an open entry of 250,000 characters",
    2 * MB,
  ),
  // The route reads at most 4,000 x 4 bytes and 4 KB
  "POST /api/chat/guest": byDefault("one question; the route allows 20 KB"),
  "POST /api/chat/guest/session": byDefault("none, or a few fields"),
  "DELETE /api/chat/guest/sessions": byDefault("none"),
  "POST /api/chat/sessions": ids,
  "PUT /api/chat/sessions": ids,
  "DELETE /api/chat/sessions": byDefault("none"),
  "PUT /api/chat/sessions/archive": ids,
  // 200 x 200 x 6 = 234 KB
  "PUT /api/chat/sessions/sharing": characters(
    200 * 200,
    "the ids of 200 people",
  ),
  "POST /api/chat/uploads": allowed(
    50 * MB + 16 * KB,
    "a video of 50 MB, and the form around it",
  ),

  // Studio
  // (8,000 + 2,000 + 253) x 6 = 60 KB
  "POST /studio/api/ask-agent": characters(
    8_000 + 2_000 + 253,
    "a selection of 8,000 characters and an instruction",
  ),
  "POST /studio/api/assist": characters(
    8_000 + 2_000,
    "a selection of 8,000 characters and an instruction",
  ),
  // (5,000 + 2,000 + 2 x 200) x 6 = 43 KB
  "POST /studio/api/cleanup": characters(
    50 * 40,
    "up to 50 cleanup review tickets",
  ),
  "POST /studio/api/clear-from-brains": ids,
  "POST /studio/api/comments": characters(
    5_000 + 2_000 + 2 * 200,
    "a comment of 5,000 characters on a passage of 2,000",
  ),
  "POST /studio/api/conflicts": ids,
  "POST /studio/api/destination": ids,
  "PUT /studio/api/document-details": byDefault("a title and one line"),
  "DELETE /studio/api/entities": ids,
  // 5 MB x 6 = 30 MB
  "POST /studio/api/entities": entry,
  "PUT /studio/api/entities": entry,
  // The table is from the form, which is an entry: (5 MB + 200,000) x 6 = 31.1 MB
  "POST /studio/api/form-file": characters(
    5 * MB + 200_000,
    "a file of 200,000 characters, and the form's table",
    32 * MB,
  ),
  "POST /studio/api/form-trial": entry,
  "PUT /studio/api/image-details": byDefault("a title and alt text"),
  "POST /studio/api/library-context": ids,
  "POST /studio/api/project-carrier": ids,
  // An address of 2,048 and two keys x 6 = 13 KB
  "POST /studio/api/push": characters(
    2_048 + 200,
    "a browser's push subscription",
  ),
  "POST /studio/api/record-sharing": ids,
  // (51 x 300 + 2,000) x 6 = 101 KB, twice: the approval repeats them
  "POST /studio/api/refine": characters(
    2 * (51 * 300 + 2_000),
    "51 ids and 2,000 characters, and an approval that repeats them",
  ),
  // 12,000 x 6 = 70 KB
  "POST /studio/api/related-entries": characters(12_000, "12,000 characters"),
  "POST /studio/api/room-activity": ids,
  "POST /studio/api/room-doors": ids,
  "POST /studio/api/room-files": allowed(
    24 * MB + 64 * KB,
    "a file of 24 MB, and the form around it",
  ),
  "POST /studio/api/room-invitation": ids,
  "POST /studio/api/room-leave": ids,
  // (20,000 + 100 mentions x 300) x 6 = 293 KB
  "POST /studio/api/room-messages": characters(
    20_000 + 100 * 300,
    "a message of 20,000 characters and 100 mentions",
  ),
  "POST /studio/api/room-missed": ids,
  "POST /studio/api/room-review": ids,
  "POST /studio/api/room-plan": ids,
  "POST /studio/api/room-assignment": ids,
  // (12,000 + 2,000 of ids) x 6 = 82 KB
  "POST /studio/api/room-assignment-update": characters(
    14_000,
    "an update of 12,000 characters, and its ids",
  ),
  // 200 x 300 x 6 = 352 KB
  "POST /studio/api/room-people": characters(
    200 * 300,
    "the ids of 200 people",
  ),
  "POST /studio/api/room-pickup": ids,
  "POST /studio/api/room-seen": ids,
  "POST /studio/api/room-withdraw": ids,
  // (200 x 300 + 10 teams x 253 + 100) x 6 = 367 KB
  "POST /studio/api/rooms": characters(
    200 * 300 + 10 * 253 + 100,
    "a name, and the ids of 200 people and ten teams",
  ),
  "POST /studio/api/shared-chat": characters(
    1_500 + 4 * 128,
    "a question of 1,500 characters",
  ),
  "POST /studio/api/shared-search": characters(
    200,
    "a query of 200 characters",
  ),
  "PUT /studio/api/translations": entry,
  "POST /studio/api/upload": allowed(
    25 * MB + 64 * KB,
    "a file of 25 MB, and the form around it",
  ),
  // 20,000 x 6 = 117 KB
  "POST /studio/api/workspace": characters(
    20_000,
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
