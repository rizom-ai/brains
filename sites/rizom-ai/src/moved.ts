/**
 * Addresses that moved, each to where its page is now. A site is served as
 * files, so each is a page that sends the visitor on at once; search engines
 * read the canonical address.
 */
const MOVED: Record<string, string> = {
  "/events": "/activities#events",
  "/challenge": "/labs/digital-autonomy#challenge",
  "/foundation": "/",
};

export const movedPages: Record<string, string> = Object.fromEntries(
  Object.entries(MOVED).map(([from, to]) => [
    `${from}/index.html`,
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Rizom</title>
<link rel="canonical" href="https://rizom.ai${to.replace(/#.*/, "")}">
<meta http-equiv="refresh" content="0; url=${to}">
</head>
<body><p><a href="${to}">This page has moved.</a></p></body>
</html>
`,
  ]),
);
