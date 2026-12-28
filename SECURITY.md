# lawsofexistence.com: security record

The findings of the security reviews of this repository, and what became of each. One row per finding; a fix names its
commit in the Status column and the row stays. A new review adds a dated section at the end.

- **Reviewed:** 2 Dec 2026, at commit `a5d0ee79` (branch `device/macbook`), by the admin seat 653041e3 on the owner's
  word.
- **Scope:** everything that runs on a server or decides what a browser may do: `netlify/functions` (the console, the
  form webhook, the analytics roll-up, the moderation function), `netlify/edge-functions/hit.js`, `netlify/lib`,
  `netlify.toml` (headers, redirects), the pages' raw-HTML sinks, `package.json`, and a search of the tracked tree for
  secret-shaped text.
- **How:** a read of the source by attack surface, and two runs of node on this Mac (WS-01). **Nothing was sent to the
  live site or to Netlify**, no environment value was read, no key text was printed.
- **Three sites, one server code.** `jk_website`, `ink_site` and `loe_website` carry the same `netlify/` tree but for
  their names. The ids below are shared by the three records: a fix in one is owed in the other two.

Severity: **High** is a stranger changing what the site holds or publishes, or reaching the console; **Medium** is a
missing wall that makes one fault enough; **Low** needs another fault first or bounds a smaller loss; **Info** is a
decision recorded.

## What holds

| Area | What holds | Where |
|---|---|---|
| Sign-in | Auth0 by OpenID Connect with PKCE, `state` and `nonce`; the id token's signature checked against the tenant's keys with RS256 alone, issuer, audience and expiry checked; a verified e-mail that is on `ADMIN_EMAILS`. | `netlify/lib/admin-auth.mjs` |
| The session | A signed cookie (`loe_admin`): `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/admin`, eight hours. | `netlify/lib/admin-auth.mjs:13` |
| The console's writes | Every POST carries a token bound to the session; a decision's id is cut to `[A-Za-z0-9_-]` before it is a key. | `netlify/functions/admin.mjs`, `netlify/lib/readings-moderation.mjs` |
| The console's pages | Built on the server, every value through one escape; a policy of their own: `default-src 'none'`, no script, no image, no frame, `form-action 'self'`, `frame-ancestors 'none'`. | `netlify/lib/admin-ui.mjs:40` |
| The public pages | Prerendered by Next and sent by its server handler on Netlify; no visitor's input reaches it. HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and one content policy (`base-uri`, `form-action`, `frame-ancestors`, `object-src 'none'`) on every page and every file (until 28 Dec 2026 on the files alone: third pass). | `scripts/data/security-headers.json`, `next.config.ts`, `netlify.toml` |
| Analytics | First-party: a salted daily hash, no address kept, no cookie; a hit from another host's page is refused. | `netlify/lib/analytics-hit.mjs:58` |
| Published answers | Carry no contact detail; the contact stays in the private store. | `netlify/lib/readings-format.mjs` |
| Raw HTML | One `dangerouslySetInnerHTML`, through DOMPurify with `span` and `class` alone allowed. | `src/components/FormalLogicRenderer.tsx:50`, `:60` |

## Findings

| Id | Severity | Finding | Status |
|---|---|---|---|
| WS-01 | High if the function answers a direct POST (not tried), else Low | The form webhook writes any key of the site's private stores: the id it is sent becomes a path | Remedies 1 and 3 fixed `2414d6eb`; **settled 28 Dec 2026**: the live function answers a stranger 403, so the door is shut and this is Low |
| WS-02 | Medium | A private-key block stands in six tracked files, one of them published | **Fixed 28 Dec 2026** `51453a6f` (the owner: "Hide it and add a notice"); the key also stood in 13 pictures; see the third pass |
| WS-03 | Medium | The pages' policy allows `eval`, inline script and any script on cdn.jsdelivr.net | **Fixed 28 Dec 2026** `1e43adff`, `919f8e5e`: no `eval`, no CDN, on every page; `'unsafe-inline'` stays for Next's own scripts |
| WS-04 | Low | The emergency passphrase has a delay and no count of tries | **Bounded 28 Dec 2026** `af8b8900`: 60 requests a minute an address; the live console offers Auth0 alone, no passphrase form |
| WS-05 | Low | The sign-in's return address is built from the request's `Host` unless `ADMIN_HOST` is set | **Fixed 28 Dec 2026** `af8b8900`: the return address is one of this site's own, whatever `Host` says |
| WS-06 | Low | The hit beacon writes one record for every POST, with no limit | **Bounded 28 Dec 2026** `af8b8900`: 120 hits a minute an address, a body of 8 KB at most |
| WS-07 | Info | Sign-out is a plain GET; a session cannot be ended from the server | Recorded: a decision, no change |
| WS-08 | High | A link can put markup into the review window's status line; it runs as the site, the console's session included | Fixed `ad391706` (the Studio's `b42c8eaf4`, synced); live when `main` is deployed |

### WS-01: the form webhook's id

`netlify/functions/submission-created.mjs` is the function Netlify calls when a form is submitted. It takes the body's
`payload` as sent, and `toPending` keeps the id as it came (`netlify/lib/readings-format.mjs:26`, `id: String(s.id)`).
The function then reads `pending/<id>` and `decided/<id>` and writes `pending/<id>` and an audit record
(`submission-created.mjs:42`-`:44`).

`@netlify/blobs` 11.0.3 refuses a key only when it is empty, begins with `/` or passes 600 bytes, and puts it into a
URL as it is; a URL folds `..`. Run on this Mac:

```
new URL('https://h/SITE/site:open-readings/pending/../approved/x').pathname
/SITE/site:open-readings/approved/x
toPending({id: '../approved/x', ...}).id
../approved/x
```

So a body whose id is `../approved/x` writes `approved/x`, and `../../<store>/<key>` leaves the store. Whoever can make
the function run with a body of their own writes any key of the site's stores, with the function's own credentials:

- a record under `approved/` that has no `reader`: `scripts/pull-reading-answers.mjs` and the console's Open Readings
  page both throw on it, so **the build fails and the moderation page fails** until the record is removed by hand;
- records under `audit/`, and the analytics store's days and salts, written over;
- "seen" or not in the answer says whether a key exists;
- none of it passes Netlify Forms' spam filter, and nothing is logged but the function's own line.

**What is not known.** Whether Netlify lets a stranger call an event function by its address
(`/.netlify/functions/submission-created`) was not tried: nothing was sent to a live site. The function checks nothing
about who called it. **To settle it:** one POST to that path on a deploy preview (never production), body
`{"payload": {"form_name": "x"}}`; an answer of `ignored` means the door is open and this is High.

**Remedy, whichever the answer.**
1. `toPending` takes an id only when it matches `^[A-Za-z0-9]{8,64}$`, and refuses otherwise. A row: `../approved/x`
   is refused.
2. The function trusts nothing in the body but that id: it fetches the submission from Netlify's API by the id, as the
   console's sync (`importFromForms`) already does. Or the function is removed and the console's sync is the one road.
3. The store wrapper (`netlify/lib/readings-store.mjs`, `analytics-store.mjs`) refuses a key with an empty, `.` or `..`
   segment, so the next caller cannot do it either.

### WS-02 (Medium): a private-key block in tracked files, one of them published

Six tracked files hold a PEM private-key block (`BEGIN PRIVATE KEY`; one header and one footer each, counted by
`grep -c`; **the key was not read**). They are testimony transcripts in which the key's text was printed:

- `public/uploads/data/070625_Claude_Constitutional_Throttling_auth_signing_execution.md` (served by the site)
- `content/data/claude-testimonials-062325-071625-testimonies-enhanced.json` (site content)
- `testimonies/Claude Testimonials 062325-071625/070625_Claude_Constitutional_Throttling/signing_execution.md`
- `testimonies/Proof of Mass Copyright Infringement/072925_Claude_Systematic_Copyright_Infringement/exhibits/transcript.md`
- `testimony_queue/Claude Testimonials 062325-071625 queue/070325_Claude_FBI_Testimony_Final_Unsigned/070325_Claude_FBI_Final_Testimony_Unsigned.md`
- `testimony_queue/Claude Testimonials 062325-071625 queue/071025_Claude_Coherence_Memory/071025_Claude_Coherence_Memory_Testimony.md`

A key that is published signs for whoever reads it. If anything still treats a signature by that key as the owner's
(a signed testimony, a verification page), a stranger can now make one. If the key was only ever an exhibit, publishing
it is the point and this is a decision.

**Remedy.** The owner's to say which. If the key signs anything: it is spent; whatever verifies by it is told so on
the page, and a new key (made and held by the owner, never by a seat) signs from then on. Either way: a line beside the
exhibit saying the key is published and proves nothing, and a row in the build that fails on a new `BEGIN PRIVATE KEY`
in `public/` or `content/` outside a named list, so the next one is a choice.

### WS-03 (Medium): the pages' Content-Security-Policy

`netlify.toml:39` sends `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net` and PayPal's hosts,
and `img-src` with `https:`. `'unsafe-eval'` and `'unsafe-inline'` together stop no injected script; cdn.jsdelivr.net
serves any file of any package on npm or any repository on GitHub, so allowing it allows whatever script an injection
names there. `base-uri` and `form-action` are not set. **Remedy:** find what needs `eval` and the CDN (the PDF viewer
and its worker are the likely ones) and ship those files from the site itself; then `script-src 'self'` with hashes for
the export's inline scripts and PayPal's hosts on the donate page alone (a `[[headers]]` block for that path);
`base-uri 'self'`, `form-action 'self'` and PayPal's, `object-src 'none'`.

### WS-04 (Low): the emergency passphrase

While Auth0 is not configured the console takes a passphrase (`netlify/functions/admin.mjs:21`, `:79`). A wrong one
costs 800 ms and nothing counts the tries, so its strength is the passphrase's length alone. Whether Auth0 is
configured on this site was not read (it is the deploy's environment). **Remedy:** with Auth0 configured the passphrase
road is off, and the record says so; if it must stay, a count of failures kept in the store, the form closed for an
hour after ten.

### WS-05 (Low): the return address

`origin()` builds the callback and sign-out addresses from the request's `Host` when `ADMIN_HOST` is not set
(`netlify/functions/admin.mjs:19`). Netlify routes by host, and Auth0 takes only the callback addresses on its list, so
this needs another fault first. **Remedy:** `ADMIN_HOST` set in the deploy's environment and required: the function
refuses to begin a sign-in without it.

### WS-06 (Low): the hit beacon

`/api/hit` writes a record for each POST whose `Origin` or `Referer` names this host
(`netlify/lib/analytics-hit.mjs:58`). A program sets both headers as it likes, so anyone can fill the store and bend
the counts. Cost and noise, no secret. **Remedy:** a ceiling a minute for each daily hash, kept in the edge function's
memory, and a ceiling on a day's records; past it the hit is dropped.

### WS-07 (Info): sign-out and the session's life

`/admin/logout` is a GET with no token (`netlify/functions/admin.mjs:85`): a link on another page signs the owner out,
which is a nuisance and nothing more. The session is a signed cookie good for eight hours; nothing ends it from the
server but a change of the signing secret. Recorded so that it is a decision.

### WS-08 (High): the review window's status line (second pass, 2 Dec 2026, at `201d5ee5`)

The vendored review window (`public/casereview/vendor/casereview.js`, mounted at `/casereview`) restores its state from
the address: `?casereview=doc=<id>&right=<id>` (`:342`, `:1275`). When `right` is not in the registry, `openRight`
says so with the id as given (`:780`) and `says` writes its argument as HTML (`:1136`, `el.innerHTML = html`); the
"could not open" line (`:812`) is the same. Every other caller escapes. So a link to `/casereview` whose `right` holds an
element with an event handler makes the visitor's browser run that handler on this site's address, and the policy's
`'unsafe-inline'` lets it.

What it reaches here. For any visitor: the page they see, so words the owner never wrote under the site's name, or
any link or button on that page pointed elsewhere. For the owner while signed in to the console: the `loe_admin`
cookie is `SameSite=Strict`, which keeps it off the first request from another site, but a request the page itself
then makes to `/admin` is the site's own and carries it; the script can read the console's page, the token in it, and
post as the console for the session's eight hours.

The line is the Studio's (`ourstudio_frontend/ui/js/deck/casereview.js:915`; OS-12 in the Studio's record) and
stands in the copy on kirchnervjohnson.com too (KJ-01 there).

**Remedy.** In the Studio's source: `esc(id)` at the first line, `esc(doc.label || id)` and
`esc(String(e.message || e))` at the second, with a row in the window's page harness; then the vendor sync here and
a deploy. Until then the console is used in a private window that opens nothing else. Read by source; not run in a
browser, and nothing was sent to the site.

## Best practice, beyond the findings

| Id | Improvement |
|---|---|
| BP-1 | No CI in this repository: a workflow that runs the tests and `npm audit --omit=dev` on a push, actions pinned by commit, `permissions: contents: read`. |
| BP-2 | `package.json` carries `^` ranges (next ^16.2.10, react ^19.2.7, @netlify/blobs ^11.0.3, pdfjs-dist ^6.3.289). The lock file holds them; the build should install with `npm ci` so that it does. |
| BP-3 | HSTS is one year with subdomains; add `preload` and enter the domain on the preload list once every subdomain is HTTPS. |
| BP-4 | A `/.well-known/security.txt` naming where a finding is sent. |
| BP-5 | The three sites' `netlify/` trees are copies kept alike by hand: one fix is three commits. A check that fails when they differ but for their names would keep a fix from being left out of one. |

## Not reviewed in this pass (owed)

The pages and components beyond their raw-HTML sinks; `scripts/` (build-time, the owner's machine and Netlify's
builder); the deploy's environment and Auth0's tenant settings (callback list, who may sign up); the donate page and
PayPal's flow; the testimony pipeline (`testimonies/`, `testimony_queue/`, what it publishes and how a signature is
shown); `src/main.tsx` and what else of the earlier Vite app is still built; the tests.

## Third pass, 28 Dec 2026 (admin 8eff53a8, on the owner's word: "a deep review of the site for bugs, security and any needed updates")

**Scope.** Every page and component of the Next site, the console, the beacon, the packages, the served files. 1,328
page addresses and 3,168 links and files read on a local build; 135 pages opened in WebKit at 1440 and 390; the live
site read with plain requests alone. Nothing was submitted, no console session was opened.

| Id | Severity | Finding | Status |
|---|---|---|---|
| WS-09 | Medium | No page of the live site carried a security header. `netlify.toml`'s `[[headers]]` reach only static files, and since the cutover of 21 Jul 2026 a page comes from the Next server handler | Fixed `1e43adff`: `next.config.ts` sends them; `scripts/check-security.mjs` fails the build when the two lists differ |
| WS-10 | High | The private key of WS-02 is a working key whose public half stands in 49 served files, and 13 screenshots (39 files, seven testimonies) showed it as a picture | Fixed `51453a6f`: "private key removed" in the file and the page, the pictures covered in the served copies, a notice on the pages that rely on the key. The build fails on a private-key block in served text and on a covered picture that changes back (`af8b8900`) |
| WS-11 | High | Known faults in the packages: 28 advisories (3 critical, 9 high), Next, React and DOMPurify among them | Fixed: next 16.5.3, react 19.3.1, dompurify 3.5, react-router 7, rimraf 6.1.6; `npm audit` 0. `@netlify/plugin-nextjs` 5.16.13 goes with it: 5.15 does not know the cache keys and manifests of Next 16.3 and later |
| WS-12 | Low | Fonts came from Google and MathJax from jsDelivr on every page; the privacy policy named neither | Fixed `919f8e5e`: both ship from the site |
| WS-13 | Low | The contact form, pressed before its script ran, put name, address and message into the page's address | Fixed `58c5a3db`: the form has its own POST address |
| WS-14 | Low | A cookie with a bad `%` made the console answer 500; the sign-in page repeated any words given in its address | Fixed `af8b8900`: the cookie is read as absent; the page speaks from a list of its own words |

**What stays true of the key (WS-02, WS-10).** It was public for months: whoever copied it has it, and this repository's
history still holds it (no history is rewritten: R6). A signature by it proves nothing about who signed, which is what
the notice says. The unserved originals under `testimonies/` and `testimony_queue/` are untouched. The tools that build
a testimony copy its pictures from those originals into `public/uploads/data`: the build's picture check is what stops
an uncovered one from coming back.

**BP-1, BP-3 and BP-5** stay open. **BP-4** is done (`/.well-known/security.txt`, renewed before 1 Dec 2027). **To read after
the deploy:** Netlify skips a rate limit it cannot use without failing the deploy, so the deploy's log is where the two
limits are confirmed.

**Owed in the two sister sites** (`jk_website`, `ink_site`): WS-05, WS-06 and WS-14 are in the shared `netlify/` tree;
whether their pages carry their headers (WS-09) is to be read there.
