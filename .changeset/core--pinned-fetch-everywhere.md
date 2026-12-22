---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/auth-service": patch
"@brains/ai-evaluation": patch
---

Every fetch to an address someone else named now connects to the address that was checked. This covers Agent Cards, peer directories, standing JWKS, atproto discovery and did:web, PLC and PDS refresh, Bluesky web fetches, references, stock-photo images, HTTP-signature key fetches, chat attachments, brain sign-in, and OAuth client metadata documents. Each hop, redirects included, looks its host up once and refuses it unless every address is public. It then connects to the first of those addresses, keeping the name in the Host header and as the TLS server name, so the certificate is still verified against the name. Before, the check and the connection looked the name up separately, so a host whose DNS answer changed between the two could reach a private address.

Brain sign-in and client metadata documents now use the shared address check. They also refuse the special-purpose ranges it refuses, such as 6to4, Teredo and documentation addresses. A sign-in to a brain whose name cannot be looked up now ends as unreachable instead of failing with an unexplained error.

A guarded fetch now takes only a URL string or URL. Before, it sent only the URL and `init` of a `Request` it was given, silently dropping the request's method, headers, body and signal. Passing a `Request` is now a type error, and an untyped caller that passes one gets a `TypeError` before anything is sent.
