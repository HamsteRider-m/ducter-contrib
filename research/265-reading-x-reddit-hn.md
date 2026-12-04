# 265: Reading X, Reddit and Hacker News the official ways (#422)

Read 2026-12-04, for #422: the author runs a daily routine that finds threads worth joining in
person (AI memory, agent memory, "second brain" tools). Hacker News works; **Reddit and X never come
back with anything.** The author only needs reads (search recent posts and comments by keyword,
open a thread, see its heat: score or likes, replies, age), posts and replies by hand, and wants
official channels only. This note checks the issue's claims and what Ducter can use today.

Tags: **VERIFIED** (seen or run here), **DOCUMENTED** (a page says so; source named), **INFERRED**
(reasoned, not seen). Web pages were read as data. No call was made to X, Reddit or OOMOL with a
credential; the OpenConnector clone was read, never run.

## 1. Who and what they feel

- **The heavy developer (the author):** the routine runs every morning and two of its four places
  are silent. Silence reads as "nothing today", which is false (D402's rule: a look that can't read
  must say so). They want the cost of X known before it bills, and never a post made for them.
- **The consumer** who asks "每天帮我看看 Reddit 上有没有人问 X": the same silence, with less idea why.
- **The fresh user:** never meets a developer console; Reddit must work with nothing to set up, and X
  must say plainly that it costs money and needs an X developer account.

## 2. X

| Claim | Tag | Source |
|---|---|---|
| Pay-per-use: **$0.005 per post read, $0.010 per user read**; a resource is billed once per UTC day ("deduplicated within a 24-hour UTC day window", a soft guarantee) | DOCUMENTED | docs.x.com/x-api/getting-started/pricing |
| Pay-per-use is **capped at 3 million post reads per billing cycle**; more needs Enterprise | DOCUMENTED | same page |
| The developer can set a **maximum spend per billing cycle**; requests are blocked once it is reached | DOCUMENTED | same page |
| Free/Basic/Pro: pay-per-use launched February 2026 (closed beta from October 2025); Basic moved to it after 2026-06-01, Pro after 2026-09-01 | DOCUMENTED (press and a third-party summary; X's own post not read) | gigazine.net 2026-02-09, roboin.io 2026-02-08, blotato.com "twitter api pricing" |
| X's hosted MCP at `https://api.x.com/mcp`, Streamable HTTP, `serverInfo` `xmcp` | DOCUMENTED | docs.x.com/tools/mcp |
| `?read_only=true` exists: "Only read tools are offered", "Write tools are refused by the server", any value but `false` turns it on (a bare `?read_only` too); a read tool is one that makes a `GET` request | DOCUMENTED | docs.x.com/tools/mcp.md |
| Its `initialize` response "includes instructions saying the connection is read-only". **No structured field is named**; the claim is in the instructions text | DOCUMENTED | same |
| Whether its tools carry `annotations.readOnlyHint`: **the docs don't say** | not known | same; owed to the first live connect |
| Without a token, `initialize` is refused: `401` with `WWW-Authenticate: Bearer resource_metadata="https://api.x.com/.well-known/oauth-protected-resource"` | VERIFIED | one unauthenticated POST, 2026-12-04 |
| Its authorization server lists `grant_types_supported: ["authorization_code","refresh_token"]`, S256 PKCE, no `registration_endpoint`, no device code: **D193's device sign-in can't be used** | VERIFIED | `GET https://api.x.com/.well-known/oauth-authorization-server`, 2026-12-04 |
| An app-only Bearer token in an `Authorization` header works, read-only, no user context, no refresh | DOCUMENTED | docs.x.com/tools/mcp.md |
| **OOMOL's X connection brings the person's own X developer app:** create it at developer.x.com, turn on OAuth 2.0, set OOMOL's redirect URI, paste its Client ID and Secret into OOMOL. Suggested scopes `tweet.read`, `users.read`, `offline.access`; `tweet.write` and `media.write` only to post. An App Bearer Token is needed for full-archive search. The page says nothing about who pays for X usage; its only billing line says to check "your X API access and billing settings" | DOCUMENTED | oomol.com/docs/twitter-oauth-app/ |
| X's pay-per-use bills the developer account that owns the app, so **X reads through OOMOL are paid from the person's own X credits**, not OOMOL's (OOMOL's credits cover only its own run) | INFERRED (not verified live) | the two pages above |
| `oo connector schema twitter --action recent_search` exists | VERIFIED (by the lead, locally) | — |

## 3. Hacker News

| Claim | Tag | Source |
|---|---|---|
| `GET https://hn.algolia.com/api/v1/search_by_date?query=…&tags=(story,comment)&numericFilters=created_at_i>…` answers with no key, stories and comments, newest first | VERIFIED | one call, 2026-12-04 |
| `points`, `num_comments`, `created_at`, `story_id` on a story; **a comment has `points: null` and `num_comments: null`**, with `story_id`, `story_title`, `parent_id` | VERIFIED | same |
| So `numericFilters=points>N` or `num_comments>N` **drops every comment**; heat filters belong on `tags=story`, a comment's heat is its story's (`items/<story_id>`) | VERIFIED | same, `tags=story` with `points>5,num_comments>2` returned 654 hits |
| `items/:id` returns the whole thread (JSON, CORS open) | VERIFIED | `HEAD …/api/v1/items/1` 200 `application/json` |
| 10,000 requests an hour per IP | DOCUMENTED | hn.algolia.com/api (a script-rendered page; the figure via search results quoting it) |
| Tags are ANDed with commas and ORed in parentheses | DOCUMENTED | Algolia's filter syntax, as the page uses it |

## 4. Reddit

| Claim | Tag | Source |
|---|---|---|
| Responsible Builder Policy (announced 2025-11-11): every use of Reddit data through the API needs Reddit's explicit approval; self-service access closed | DOCUMENTED | Reddit Help "Responsible Builder Policy" (the page answered 403 to an automated read; quoted via r/redditdev mirrors and search results) |
| Unauthenticated `.json` endpoints shut (announced 2026-05-28; 403 since late May 2026) | DOCUMENTED | dev.to write-ups, TechCrunch 2026-09-30 |
| New API access requests stopped **2026-10-31**; RSS ended **2026-11-13** (seen dead from 11-17); unregistered apps removed from **2027-01-12**; remaining public access closes **March 2027** | DOCUMENTED | TechCrunch 2026-09-30 "Reddit is killing RSS feeds, ending public API access because of AI bots", TechRepublic, ppc.land, Feeder's knowledge base |
| "Commercial" includes use by or on behalf of a business | DOCUMENTED (the issue's reading of Reddit's Data API terms; not re-read here) | Reddit Data API Wiki |
| No official Reddit MCP server | DOCUMENTED (none found) | — |
| A web search engine's own index of `site:reddit.com` needs nothing from Reddit, and opening a result is the person's own visit | INFERRED | — |

## 5. OpenConnector (`oomol-lab/open-connector`, `f19df57`, read only)

| Finding | Tag | Where |
|---|---|---|
| `hackernews`: no auth; `search_posts` (Algolia `search`, by relevance), `get_latest_posts` (`search_by_date` with **no query**), `get_item`, `get_user`… | VERIFIED | `src/providers/hackernews/{actions,executors}.ts` |
| Its search takes `query`, `page`, `size` ≤ 20 and `tags`, **no `numericFilters`**, and joins `tags` with commas (AND), so `["story","comment"]` finds nothing; a single `"(story,comment)"` tag passes through | VERIFIED | `executors.ts` `searchPosts`, `readOptionalTags` |
| So the provider can't ask "newest stories and comments on these words since Monday, with heat"; a plain Algolia call can | VERIFIED | above |
| `twitter`: OAuth 2.0 (PKCE) or `custom_credential` (`userAccessToken`, optional `appBearerToken`); reads include `recent_search`, `search_recent_counts`, `post_lookup_by_post_id(s)`, `retrieve_posts_that_quote_a_post`, `full_archive_search` | VERIFIED | `src/providers/twitter/{definition,actions}.ts` |
| **`hide_replies` is declared `"read"` but sends `PUT /2/tweets/:id/hidden`** | VERIFIED | `actions.ts:194`, `runtime.ts:306` |
| **`pin_list` is declared `"read"` but sends `POST /2/users/:id/pinned_lists`** (its twin `unpin_list` is `"destructive"`) | VERIFIED | `actions.ts:363`, `runtime.ts:844` |
| With only an app bearer, `recent_search` and the post lookups **fail** ("twitter request token is missing"): they send `context.userAccessToken` only; the app bearer is used by full-archive search and compliance jobs. The issue's "custom_credential with only the app bearer gives the same reads" is **wrong** | VERIFIED | `runtime.ts:130`, `executors.ts:44`, `definition.ts` (the field's own description) |
| `recent_search` takes `tweetFields`, `maxResults`; the result carries `publicMetrics` | VERIFIED | `runtime.ts:1180–1200`, `:1423` |
| `reddit`: OAuth with the person's own Reddit app (`clientSetup` → reddit.com/prefs/apps); reads `search_posts`, `list_posts`, `get_post_comments`; self-hosted, it needs an app Reddit no longer approves | VERIFIED (the code), INFERRED (approval) | `src/providers/reddit/*` |
| Ducter's own mapping: the oo CLI decides read or write from the action's name (`ooOp`: `hide_replies` and `pin_list` are already writes); an OpenConnector or OOMOL Hosted catalog is **believed** (`operationType`), so both ran without a card there | VERIFIED | `packages/core/src/{oo-link,connections}.ts` |

## 6. What web search Ducter's partner and tasks have today

| Fact | Tag | Where |
|---|---|---|
| The partner has no web tool of its own (D378); its quick web look (D380) runs Claude Code with `--tools WebSearch,WebFetch` only, on haiku; not offered on Codex | VERIFIED | research/149, `harness-facts.ts` `webLook` |
| A task (a routine's run is one) on Claude Code has its built-in `WebSearch` and `WebFetch`; Ducter turns them off only for the judge and the writer | VERIFIED (code) | `harness-facts.ts` `noWeb`, `judge.ts`, `spine/writer.ts` |
| A task on Codex has its hosted `web_search`, left at Codex's own default (`cached`: an index, not a live fetch; `live` is opt-in) | DOCUMENTED (Codex config docs: `disabled`/`cached`/`indexed`/`live`), default INFERRED | `harness-facts.ts` codex `noWeb` |
| A `site:reddit.com` query with a recency window is the engine's business: Claude Code's WebSearch has domain filters but no date parameter, so "the last week" goes in the words | INFERRED | — |
| A routine can be told how to look: every run's brief is built in `routines.ts` (the partner's routines and the person's own); that is where a "how to read these sites" block belongs, not `persona.ts` | VERIFIED (code) | `packages/core/src/routines.ts` |
| Ducter refused an MCP address with any query (`normalizeUrl`), so `https://api.x.com/mcp?read_only=true` was **refused as a bad address** today | VERIFIED | `connections.ts` `normalizeUrl`, its test |
| Ducter reads an MCP tool as a read only with `readOnlyHint: true`, and never stored or read `initialize`'s instructions | VERIFIED | `connections.ts` |

## Implications for Ducter

1. **X through OpenConnector (the author's choice):** the `twitter` provider in OOMOL, oo or the
   person's own OpenConnector, signed in with OAuth, read scopes only (`tweet.read`, `users.read`,
   `offline.access`), the connection's X row saying so and saying that the person's own X account
   pays (about $0.005 a post; set a cap). X's MCP with an app Bearer token stays a documented
   alternative.
2. **A catalog's `"read"` can be wrong.** Guard it: an action whose name starts with a changing verb
   (`hide`, `pin`, `mute`, `follow`, `like`, `send`, `create`…) is a write whatever its catalog says.
   File the two mislabels upstream.
3. **A server that says it only reads** (X's `read_only`) can make its tools without a write hint
   reads; a tool that says it writes stays a write. The address must keep `read_only`.
4. **Reddit through web search only**, `site:reddit.com` and the last week, links with title, snippet
   and age; never reddit.com in Ducter's browser; "looked through web search only" said once when it
   finds nothing. Building a Reddit connector is not worth it: it closes in March 2027.
5. **HN through a plain Algolia call** (`search_by_date`, `tags=(story,comment)`, a time filter), heat
   from stories; the OpenConnector provider can't filter by time or heat. A source plugin would be
   the clean shape later (it needs a new plugin kind and runtime).
6. **No per-routine post cap exists to reuse:** a routine's budget counts model tokens
   (`DEFAULT_MONTH_TOKENS`), not items a service returns. A cap is asked of the run in words;
   X's own spend cap is the hard one.

## Summary

X: pay-per-use, $0.005 a post, capped by the person in X's console; its MCP has a documented
`read_only` mode declared only in prose, and no device sign-in. OOMOL's X needs the person's own X
app, so their X account pays. HN: Algolia `search_by_date` works with no key; comments carry no heat,
so heat filters go on stories. Reddit: closed to new API users, RSS and `.json` gone, public access
ending March 2027; web search is the honest path. OpenConnector's `twitter` marks `hide_replies` and
`pin_list` as reads (both write) and needs a user token for its recent search. Ducter refused X's
read-only address and believed a catalog's read: both fixed under D-PENDING.
