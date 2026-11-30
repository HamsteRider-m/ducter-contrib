# The website (ducter.ai)

The site is `apps/site` (Astro, static, deployed on Vercel): the landing page, `/download`, and the
user docs rendered from `docs/` at `/docs`. What it says was audited in
[site-audit-2026-11.md](site-audit-2026-11.md); this note is how it is built and what is still owed.

## Pages

- **`/`** (D326, D414, D558) answers a visitor's questions in their order, each section with a real
  screen of the app or the app's clay art where it shows the product: the hero (D558's promise as
  the `<h1>`, D414's line as its quiet line, **Get started** and **See how it goes** in a left column
  under the clay character, and the whole product on the right: Tasks on a Mac running off the page's
  edge and the conversation on a phone in front of it, all in the first screen; below 1000 px D718's
  narrow hero, the framed whole product and its caption under the buttons; D718, D-PENDING),
  **How it goes** (the hero's former two-line lede and the trust line as its opening, then one real
  job in three steps, on the hero's paper), **For what you build: a whole team of AI agents** (a task
  opened at full width beside every other task, `task-open`), **Ducter is for you if** with **Before / With Ducter**, **For the
  rest of your day: a partner that looks out for you**, **On your computers, and as far as you let
  it reach** (the Isles, still drawn, then **Everything it can reach**: twelve cards into the docs),
  **It only asks when it matters** (On hand on a phone), **Reach it from anywhere** (Mac, iPhone and
  iPad, Android, a server, then a fifth card for the chat apps: iMessage, WeChat, Feishu / Lark,
  DingTalk, WeCom, Telegram, Slack, the same seven the reach card names), **It remembers you** (Memory),
  **Nothing goes out without your OK** (Done for you, and what it never does), **Open source, and
  yours** with a Get started card, **Questions people ask** (folds, the same words as the page's
  `FAQPage` data, `src/lib/faq.ts`), then the film. How it's built is not on the page: it's the
  README's "Under the hood", linked from the footer as **How it's built**.
- **`/llms.txt`** (D558): what Ducter is, then every docs page by the docs' own groups with its
  description, then the landing's questions; built from the same sources (`src/pages/llms.txt.ts`).
- **`/start`** (D326), **Get started**: the nav's and the home page's main action. One question,
  **Where should Ducter live?** (This Mac / A server I have / Not sure), as radio cards; the chosen
  path alone shows below (CSS `:has`, so it works without JavaScript; without `:has` all three show
  in turn; `start.ts` only picks the default for the device and follows `#path-…`). Each path puts
  **Let your AI agent do it** (one sentence to paste into Claude Code or Codex, pointing at
  `https://ducter.ai/skills/ducter-deploy/SKILL.md`, which works whether or not the repository is
  public) beside doing it yourself: on a Mac the download leads and the agent is beside it, on a
  server the agent leads. Each path ends with **What happens next** (the app opens, the partner's
  name, its first words; or sign in, `ducter pair`, connect the Mac) and how the phone comes in.
  **Not sure** helps pick, says plainly there's no Windows app, and on a phone offers to email or
  copy the link.
- **`/download`** (D319) lists every way to get Ducter, chosen by where you are: **1. Where Ducter
  lives** (Mac, Linux server), **2. Where you reach it** (iPhone and iPad, Android, any phone's
  browser), **Other ways** (the command line, your AI agent), then the files with sizes and
  SHA-256, and notes (mainland China, updates, Windows). The top card is the visitor's own
  device (`src/lib/platform.ts`; an iPad that asks for desktop pages is told by its touch screen);
  its card in the lists leads its group with **This device**; nothing is hidden. Without
  JavaScript it reads Mac first. It opens with "New to Ducter? Get started"; the files close it as one
  quiet line (each file and its size, SHA256SUMS.txt, the release notes): D326 took out the
  checksum table and its command, since the installer checks every file itself.
- **`/changelog`** (D344), **What's new**: the repo's `CHANGELOG.md` read at build time
  (`src/lib/changelog.ts`; no copy, no GitHub call). Each `## X.Y.Z - YYYY-MM-DD` heading gives the
  version and its date. The latest three releases are open cards: the version (a self-link), the
  date, the whats-new block's English lines as the headline (the same lines the update cards show),
  then the sections as written. Older ones fold by month in native `<details>` (readable without
  JavaScript; the browser's find opens a fold). Every release has the anchor `#<version>`, which the
  apps' **See what changed** opens; `changelog.ts` opens and lands on a fold a link points at. Linked
  from the footer (**What's new**, in place of GitHub's Releases), `/download`'s release line and
  release notes, and the docs index. `test/changelog.test.ts` fails on decision numbers, source
  paths or unrendered code in what a visitor reads, so a CHANGELOG section stays in user words.
- **`/docs`** renders `docs/*.md` with an `order`. The sidebar's groups are `docs/README.md`'s own
  `##` sections, in its order (`groupDocs` in `src/lib/docs.ts`); Previous and Next follow it. A
  page with three or more `##` sections gets **On this page**: a rail at 1240 px and wider, a fold
  under the lede otherwise. Every code block has **Copy**.

## Release facts

`src/lib/github.ts` reads the latest release at build time: the tag, its date, its page, and the
assets by the names `.github/workflows/release.yml` gives them (`Ducter-<v>-arm64.dmg` and
`Ducter-<v>-x64.dmg`, `ducter-<v>-linux-{x64,arm64}.tar.gz`, `Ducter-<v>-android.apk`,
`SHA256SUMS.txt`), with each
file's checksum from `SHA256SUMS.txt` (`test/download.test.ts` holds the names to release.yml).
`/download` also asks GitHub's API once in the visitor's browser (no key) and moves its links,
sizes and version to a newer release when the release has its Mac `.dmg`s and `SHA256SUMS.txt`; any
failure keeps the build's links. The nav's button and the home page's main action are **Get
started** (`/start`, D326); every **Download** link (the nav, the footer) goes to `/download`.

## Look

Pebble, the same tokens as the clients (`src/styles/site.css`), with **Pebble dark** following the
system (the web client's dark values, D319). Code and terminals stay dark in both modes; a drawn
phone keeps its light lock screen; the Isles keep their daylight water. JetBrains Mono's ligatures
are off, so the Mac file names read as typed. The site is English only.

## Checking it

`bun test apps/site`, `bun run build` in `apps/site`, `bun scripts/check-links.ts`, and headless
Chrome at 1440 and 390 (iPhone user agent), light and dark, of `/`, `/start`, `/download`, `/docs`,
`/changelog` and a docs page (`.shots/d319/`, `.shots/d326/`, `.shots/changelog/`). Emulate reduced
motion for an anchored shot: the page scrolls smoothly, and a headless Chrome never finishes it.

## Pictures

`public/shots/<name>-{light,dark}.webp`, shown by `components/Shot.astro` (the dark one follows the
system). They are real screens of the web client: headless Chrome against a demo core on port 7960,
`localStorage["ducter.notify.asked"]="1"` before load so the notification ask stays out of frame,
and loaded once more so the conversation is read (no New messages line) and starts at the top; the
clock is set with a time zone override so the note says a morning time.
`many` (D414; the hero's Mac since D-PENDING: On hand full width, `#onhand/full` at 1440 × 1000 and 2×, cropped to 1440 × 750 and saved at 1920 wide, from `DEMO_LANG=en bun apps/web/demo-onhand.ts`) and `task-open` (D-PENDING, *For what you build*: `#task=t_wamp/full` from the same demo at 1440 × 1000 and 2×, cropped to 1440 × 750 and saved at 1920 wide; `task-open-phone`, `#task=t_wamp` at 390 × 800 and 2× cropped to 780 × 960, is `Shot`'s `phone` at 700px and below); `errand-phone` (D-PENDING, the hero's phone: the conversation at 390 × 660 and 2×, scrolled to the end, the table for four asked for and booked), `hero` (720 × 900 at 1.5×) and `onhand-phone` (390 × 800 at 2×, `#onhand`, ending on the space under the two Needs-you cards) come from
`DEMO_LANG=en bun apps/web/demo-site.ts` (`hero-*` stays until the og pipeline stops reading it;
`many-phone` left with D718's wide hero); `whole` (D681, the hero below 1000 px: a Mac and a phone in one framed composition, the same as the README's hero, 1600 × 947 from the 2× scratchpad capture); `memory` (`#settings=memory`, the sheet clipped) and
`done-for-you` (Done for you opened from On hand, clipped) from `DEMO_LANG=en DEMO_MEM=ready
DEMO_DID=1 bun apps/web/demo.ts`. Resized to WebP (quality 82); each is under 70 KB. Retake them
when the screens they show change, then redraw the share image (below).

`shots/onhand-2x.png` (2880 × 2000 PNG, 348 KB) is not a page image: it is the 2x source for the
share card, captured the same way from `DEMO_STATE=one` and never resized or re-encoded.

## Owed

- **README screenshots.** Resolved 2026-11-27 (the README showed the site's own real shots,
  `many-{light,dark}.webp`, under 70 KB each, inside D75; `scripts/readme-shots` stopped feeding
  it). Superseded 2026-11-29 by D681: the README's hero is again a `.github/readme/` composition,
  retaken from today's screens (a Mac and a phone, light and dark), and the clay cards return as
  the site's own `apps/site/public/art/*.webp`. Raw captures stay in `.shots/d319/readme/` as
  evidence.
- **Chinese.** The site and the docs are English only (kept by D326). The zh line and paragraph are
  designed ([positioning.md](positioning.md), D414); a 中文 home and Get started come when the site
  goes bilingual, with `/download`'s mainland-China note (D78's type is already in the CSS).
- **A mirror for mainland China.** Releases come only from GitHub; `install.sh` has no mirror. If
  one is set up, `install.sh` and `/download` say so together.
- **The share image with D558's promise** was redrawn (`og.png?v=8`, layout A, no overlap) but not
  re-rated: the thumbnail test of 2026-11-18 should be run again on the new composition.
- **Docs search.** Twenty-odd pages, no search; Pagefind at build time is the cheap option.
- **From the real Mac app** (D326): the hero in the Mac window, and a Devices picture to replace the
  drawn Isles if the real view reads as well. The web client's Devices sheet is a list.
- **Dead CSS.** The drawn hero chat, board, phone, ledger and task window are gone from `/`, and their
  rules in `site.css` can go (`main.ts`'s scenes went in the 2026-11-18 copy pass).
- **An accessibility pass with a checker** (axe) on all three page kinds; done by hand so far
  (skip link, focus rings, `aria-current`, the dark tokens' contrast from the clients).

## 2026-11-17: the landing page from the visitor's side (D326)

The author: "网站里的内容比如 'Small windows on purpose' 这个用户根本不应该需要知道也不关心 … 'Say it
once. Hear back when it's done.' 都不足够表达我们的特点", and then "首页的 call action 是不是应该是 get
started? get started 足够优雅顺滑无障碍么？"

- **Who, and what they feel.** The developer from a forum or GitHub wants proof in five seconds; the
  consumer wants to know it helps their life and won't pester them or touch their money; the fresh
  visitor, often on a phone from a friend's link, wants plain words and to know whether it's for
  them. Before: eleven sections mixing builder internals (small windows, the facts registry,
  budgets as tests, OAR) into the story, errands and trust saying the same thing twice, and a
  terminal block as the way in. After: one line that says what it is and how it treats your
  attention, a real screen, seven sections that each answer one question, and one calm path to
  install.
- **The tagline** (research/113; superseded by D414, [positioning.md](positioning.md)): **Your own
  personal AI. It does the work, and asks only when it matters.** / **你自己的私人 AI：替你把事办完，只在要紧时找你。** Ten candidates scored on a rubric
  and by five naive LLM raters; it is the only one none rated below 3. The subhead says where you
  talk to it and that anything spending money or reaching people waits for your OK; "your own Mac
  or server", "open source" and the agents' names are the small print.
- **The hero picture** is the real morning note above a finished errand (raters 21/25 for the note above a
  finished job; the job became a dinner booked in 2026-11-18, see the share image), with a caption.
- **Get started** replaces Download as the main action (above).
- **Bilingual:** not now. The site stays English; the zh tagline is designed with the en one and is
  the line for the app, a zh README or film. A 中文 site is a todo with its trigger (a mainland
  China mirror, or the first zh launch).

## Copy pass, 2026-11-18

The author: "网站视频下边的文字很奇怪，我觉得需要删掉 … 很奇怪的不面向用户的表达要仔细打磨". Every visible string on
`/`, `/start`, `/download`, `404`, the nav, the footer, the meta and the docs index's chrome was read as
a fresh visitor would. `test/copy.test.ts` now fails on a joined fact strip (D291) or a builder's
word (OAR, harness, eval, worker, tarball, binary, arm64/x64, SHA256, a decision number, a bare
`.dmg`/`.apk`) in what a visitor reads, in the sources always and in the built pages after a build.
Page titles say the page, then the site, with an en dash (D346: **Install – Ducter docs**), and the
test reads them too. Shots: `.shots/site-copy/`.

| Where | Before | After | Why |
|---|---|---|---|
| `/` film | "The launch film · 56 s · also in Chinese and square" | nothing | a caption about the file, not the visitor; the site is English (D326), so no zh toggle |
| `/` film | aria/alt "The launch film, 56 seconds" | "A one-minute film about Ducter" | says what it is, not its runtime |
| `/` hero small print | "… Latest: v0.0.72 · November 17, 2026." | dropped | a version number is no reason to start; `/download` says it |
| `/` stickers | "Tasks in a Mac's apps" / "Its own Android phone, on a Mac" / "Through Tuwa or your own number" | "Works in your Mac's apps" / "A phone of its own, on your Mac" / "It phones for you once you say Call" | plainer; Tuwa means nothing before you need it (the docs name it) |
| `/` Isles | "Asleep · carries on when it wakes"; toast "Codex · Signed in · shared by 2 devices"; labels "Browse the web · added" | "Asleep, picks up when it wakes"; "Codex is signed in on Mac mini"; "Browse the web, added to this Mac" | D291 |
| `/` Mac card | "for Apple silicon" | "for a Mac with Apple silicon or Intel" | both Macs run the same app; the two builds are picked by CPU (D346, D688); the macOS version is said on /download and /start, not the home (D-PENDING) |
| `/` Android card | "straight from GitHub; it updates itself" | "Download the app here; it keeps itself up to date" | where it comes from is our business |
| `/` chat apps | "… or Slack, It's the same conversation" | "… or Slack. It's …" | typo |
| `/` errands | "fills in forms …, books, and even makes a phone call" | "makes bookings, and can even phone a restaurant" | "books," dangled |
| `/` trust | "Privacy and safety, in full." | "The whole story is in Privacy and safety." | a fragment |
| `/` open | "Apache 2.0. Every line …" | "Under the Apache 2.0 license. …" | a bare licence name isn't a sentence |
| footer | "Apache 2.0 · © 2026 the Ducter authors"; "Releases" | "© 2026 the Ducter authors. Free under the Apache 2.0 license."; "What's new" | D291; say what the link gives you |
| og:image:alt | "… It runs on Claude Code, Codex, pi or DeepSeek Harness." | "Ducter's clay character sitting on a laptop, beside the words: Say it once. …" | describes the picture; the redraw is still owed |
| 404 | "Back to the start" | "Go to the home page" | "start" now means Get started |
| docs index fallback | "install steps are on the home page" (`/#install`) | "Get started walks you through setting Ducter up" (`/start`) | the home page has no install steps since D326 |
| docs README glossary | "Go · Hold · Reply…", "Partner · Settings", "Stop Ducter · Wake" | "Go, Hold and Reply…", "Partner and Settings", "Stop Ducter and Wake" | D291, shown on the docs index |
| `/start` Mac | "Apple silicon"; "a key from"; "Signed and notarized by Apple … checks it against the release's checksum" | "a Mac with Apple silicon or Intel (macOS 13 or later)" (D346, D688); "an API key from"; "Apple has checked it, so it opens like any other app … makes sure nothing was damaged on the way" | people's words |
| `/start` server | "x64 or arm64"; "install Ducter as a service"; "Either one sets up HTTPS" | "an Intel, AMD or ARM processor"; "so it starts by itself and keeps running"; "Then give your phone and Mac a way in" | jargon to plain |
| `/start` ends | "The full walk-through · Every download" | "Want more detail? Read the full walk-through, or see every download." | D291 |
| `/download` meta | "… with its size, checksum and what it needs" | "… and what each one needs" | |
| `/download` release line | "Ducter 0.0.72 · released November 17, 2026" | "The latest is version 0.0.72, from November 17, 2026." | D291 |
| `/download` top card | "69 MB · Apple silicon · macOS 12 or later"; "Android 8 or later"; "signed and notarized" | "For a Mac with Apple silicon or Intel, on macOS 13 or later." (D346, D688); "For Android 8 or later."; "checked and signed by Apple" | D291; size isn't needed to decide |
| `/download` Mac buttons | one "Download for Mac" | "Download for Apple silicon" and "Download for Intel", the visitor's CPU leading when Chromium says (D688) | both links always present; Safari's UA can't tell the CPUs apart, so it leaves both |
| `/download` buttons | "Download .dmg 69 MB", "Download .apk 3 MB" | "Download for Mac", "Download for Android" | say what it's for, not its format |
| `/download` Linux | "x64 bundle", "arm64 bundle"; "64-bit Linux on x64 or arm64 … HTTPS is set up"; "Unpack the bundle for your server's CPU" | "For Intel or AMD", "For ARM"; "64-bit Linux with systemd (Ubuntu, Debian and most others), on an Intel, AMD or ARM processor … the secure address is set up"; "Download the file for your server's processor above" | the picker says it in people's words |
| `/download` AI agent line | "needs an AI agent, Claude Code, …, installed and signed in" | "Ducter does the work through an AI agent on that computer (…), signed in with the plan you already have" | reads as a sentence |
| `/download` iPhone and Android | "On an iPad held across, On hand stands beside …"; "Beta builds expire after 90 days"; "straight from each release, signed"; "On hand meet at the fold" | "On an iPad turned sideways, what needs you sits beside …"; "Each beta version lasts 90 days, and TestFlight brings you the next one"; "Download the app here"; "what needs you sit on either side of the fold" | translated English; On hand isn't introduced on the site |
| `/download` browser | "From outside on a Mac" | "Reach from outside on your Mac" | the glossary's ability name |
| `/download` command line | "puts `ducter` in `~/.local/bin`: with the app on a Mac, as the bundle on Linux"; "Every command · Build it from the source" | "also gives you the `ducter` command, on a Mac or on Linux"; "See every command, or build it from the source." | jargon; D291 |
| `/download` agent card | "with the deploy skill. Ask it:" | "following Ducter's setup guide. Paste this:" | "skill" is the agent's word |
| `/download` files | "The files in Ducter 0.0.72: Ducter-0.0.72-arm64.dmg … SHA256SUMS.txt" | "Every file in version 0.0.72: Mac with Apple silicon, Mac with Intel (D346, D688), Linux server (Intel or AMD), Linux server (ARM), Android, Checksums" | the one place a person picks a file, in people's words |
| `/download` notes | "checks each file against its checksum … check them against SHA256SUMS.txt"; "checked against the release's checksums first" | "never installs a broken download … compare with the checksums above"; "checked before it installs" | the visitor needs the promise, not the mechanism |

**The two Mac builds.** The Mac app ships as `Ducter-<v>-arm64.dmg` for Apple silicon and `Ducter-<v>-x64.dmg` for Intel, never a universal binary (the bundled Bun is ~145 MB, so universal would double every Apple-silicon download). `/download` and `/start` always show both links; both use the same `apps/site/src/scripts/mac-pick.ts`: when Chromium's high-entropy `architecture` says the visitor's CPU, the matching one leads and wears the one clay button, and the other stays beside it. Safari reports "Intel Mac OS X" on every Mac, so it is never read for this: both downloads remain, and the line under them says where to look (Apple menu › About This Mac). The one-line installer makes the same choice from the real hardware, not a Rosetta shell. `apps/site/test/mac-pick.test.ts` runs both built pages in Chrome with faked `navigator.userAgentData` for Intel, Apple silicon and unknown, and checks the order, the primary style and that both links stay.

Also gone: `main.ts`'s four dead scenes (the drawn hero, board, phone and ledger; nothing on the
page had their elements), which still held joined strings.

## The share image (D346)

`public/og.png` (1200 × 630, also twitter:image, linked as `og.png?v=8` so X and Slack fetch it
again) is what WeChat, X, Slack and iMessage show when someone shares ducter.ai: for many people the
first thing they ever see of Ducter. `apps/site/scripts/og.mjs` (`bun run og` in `apps/site`) draws
it from an HTML template in headless Chrome, with the site's Bricolage, palette and clay art and the
real hero shot (`public/shots/hero-light.webp`). It renders at deviceScaleFactor 2 (2400 x 1260),
downsamples to 1200 x 630 with Lanczos, and saves a full-colour PNG with no palette step (277 KB
now; under 400 KB). It reads the tagline from the home page's `<h1>`; `test/copy.test.ts` fails if the alt in
`Head.astro` doesn't carry that line, so a new line means running it again. Retaken shots mean the
same. `--layout b|c --out <file>` draws the two that lost.

**The composition, redrawn 2026-11-27 and revised 2026-11-28.** The headline sits on the left with
its second line, the real screen on the right fully inside the card, and a small character beside
`ducter.ai` in a signature row at the lower left. The screen keeps its own top padding and shares
the headline's cap line and the signature row's baseline; nothing overlaps. The same
pipeline draws GitHub's social preview at 2560 × 1280 (1280 × 640 CSS at 2x): `--layout social` reads
the Line from [positioning.md](positioning.md), takes one real screen of On hand from the fresh 2x
capture `public/shots/onhand-2x.png`, and writes `.shots/brand/social-preview.png` as a full-colour
PNG (266 KB). At 400 px wide the line still reads and the card reads as a real app. The site's
1200 × 630 `og.png` keeps its earlier composition and hero screen, with the home page's promise;
only the 2x, full-colour pipeline is shared. Neither was re-rated with the five naive raters.

**Three layouts, rated** (`.shots/og/cand-{a,b,c}.png`, the 300-px thumbnails beside them; the winner
`.shots/og/winner-a.png`). Five naive LLM raters (Haiku), the same five as research/113: a developer
from a forum (en), a consumer who uses a chat assistant for life admin (en), a teacher sent the link
on her phone (en), an office worker in Shanghai sent it on WeChat (zh), an indie developer from
GitHub (zh). Each saw the three as thumbnails first and then full size, under neutral letters in a
different order, and said what it thinks the product is, would it tap (1–5), and whether the words
read at thumbnail size. One run each; LLM proxies, not people. **The table is the 2026-11-18 test;
A was redrawn on 2026-11-27 with the same text-first order and no overlap, so its 18/25 and the
notes below describe the old card.**

| Layout | What it is | Dev en | Consumer en | Fresh en | Consumer zh | Dev zh | Σ /25 | Would tap |
|---|---|---|---|---|---|---|---|---|
| **A** | the line left; the whole screen right, running off the bottom; the character beside it | 4 | 3 | 4 | 3 | 4 | **18** | 3 of 5 |
| B | two real cards (the note's first item, the finished job) large; the line across the bottom | 3 | 3 | 3 | 2 | 3 | 14 | 0 |
| C | the character big, holding up the morning note; the line right | 3 | 3 | 4 | 3 | 3 | 16 | 2 (both consumers) |

- **A won** on proof: the developers tapped it because the screen shows a real job finished ("nothing
  is pushed", Merge into main); the teacher because the chat reads as something she can message.
- **Every rater read the headline at 300 px and nothing else.** The line carries the card; the
  screen says "a real app", not its words.
- **What lost A points:** the finished job was a developer's (HawDB, a branch, Merge into main),
  which told both consumers "not for me"; they chose C, which shows only the morning note.
- **Redrawn with an errand (2026-11-18).** The hero shot's finished job is now a dinner booked (a
  table for four on Saturday, no stairs for Mom; "Booked … free to cancel until Friday noon";
  `apps/web/demo-site.ts`), the same shot as the home page's hero and `onhand-phone`'s Done today, so
  all three were retaken. The same five raters, old (the code job) against new, under neutral
  letters in alternating order, one run each (`.shots/polish-0075/og-raters.json`):

  | og.png | Dev en | Consumer en | Fresh en | Consumer zh | Dev zh | Σ tap /25 | Picked |
  |---|---|---|---|---|---|---|---|
  | Old: a flaky test fixed | 4 | 2 | 2 | 2 | 4 | 14 | 2 (both developers) |
  | **New: a table booked** | 2 | 4 | 4 | 4 | 3 | **17** | 3 (both consumers, the teacher) |

  The trade flipped as expected: the developers now read "everyday errands" and tapped less, and
  everyone else read it as theirs ("made for someone like me" 1 → 4–5). The new one stays: the
  developer's case is said on the page itself (since D414, the builder section that leads the
  page and its On hand screen) once they tap, and the card is the first thing most people see. Every rater still read
  only the headline at thumbnail size.
- Three raters found the clay character childlike for a tool and two liked it; it stays (it is the
  partner), at the size of one supporting element.

**No square variant.** X, Slack, iMessage and LinkedIn take the 1.91:1 og:image. WeChat, shared
from its browser without the official-account JS-SDK, picks its own thumbnail and crops it square;
which image it picks is not documented (community reports only), so a square og.png would change
nothing there. Revisit if Ducter gets an official account with the JS-SDK.


## 2026-11-20: a personal AI for builders, on the first screen (D414)

The author: the site and the GitHub description "没有真的抓住我们的精髓", and on the first pick: "personal
ai + ai agent for builders on your own computers or servers 大概核心是这个". The words and why are in
[positioning.md](positioning.md) and [research/170](../research/170-builders-line.md). On the page:
the hero's line ("A personal AI for builders." and its quiet line), lede and trust line; the
builder section first, **For what you build: a whole team of AI agents**, with `many` (On hand on a
Mac) and three points; then **For the rest of your day**, its middle card's example no longer code;
the bands re-alternated (many deep, what plain, asks deep, devices plain, where deep, memory plain,
trust ink, open deep). The hero's `<h1>` is a step smaller (`clamp(40px, 4.9vw, 68px)`). Shots:
`.shots/positioning/` (hero at 1440 and 390, light and dark, en and a zh rendering of the designed
words; the builder section at 1440 and 390; full pages).

## 2026-11-25: the first thirty seconds (D558)

The author: 「仔细深思学习给我们的官网 readme 好好打磨一下吧……我们能连各种东西有浏览器 phone 啥的是不是也要提一下」.
The reasoning and the words are in decisions.md (D558) and [positioning.md](positioning.md); the
evidence is [research/227](../research/227-similar-project-framing.md).

- **Who lands, and the first thirty seconds.** The developer from GitHub knows the category from
  D414's line but sees no job go through; the consumer and the fresh visitor read "builders" and
  "servers" and decide it isn't theirs before anything says what changes for them. Now the promise
  comes first, one real job follows in three steps right under the hero, then a list to recognise
  yourself in and the pain before the features.
- **The bands** re-alternate around the new sections: hero and How it goes plain, many deep, fit
  plain, what deep, devices plain, asks deep, where plain, memory deep, trust ink, open plain,
  questions deep, the final plain.
- **The cards** (How it goes, Everything it can reach) and the folds reuse the site's card and the
  changelog's fold; the drawn check is the page's own. The reach cards lift on hover and press in
  70 ms, and are links (the whole card) to the page that says how.
- **Shots:** `.shots/site-polish/` (every page at 390, 768, 1024 and 1440, light and dark, with 2x
  crops of the new sections and the before of the hero).

## 2026-11-27: the phone shot ends on whitespace, and the chat apps are a fifth card (D639)

The author's three notes on ducter.ai 0.1.98. **No text is cut by a device frame:** `onhand-phone` is
retaken at 390 × 800 (2×) so the last thing in the frame is the space under the second Needs-you
card, and the alt says only what is shown. **The chat apps are a sibling of the device cards:**
`.chats` is one full-width surface card; the heading and sentence sit left with a quiet **Set one
up**, and the five apps sit right as 60 px clay wells, their marks in the site's ink. Feishu / Lark
has no Simple Icons mark, so it gets a plain drawn speech bubble; its DMs-only fact lives in
`/docs/chat-apps`. Under 900 px the copy leads, the five tiles follow, and the link closes; at 320
they wrap 3 + 2. **Footer:** `con` (con.nowledge.co) sits beside Nowledge Mem as one family. Shots:
`.shots/site-chat/{before,after}/`.

## 2026-11-27: the tab icon, the GitHub card, and the README a builder lands on

The author asked for three things: the tab showed a hard-cornered square, GitHub had no social
preview and a 334-character description, and the README was 232 lines with stale shots and stale
claims. Nothing here was applied to GitHub; the description, topics and upload are the lead's by
hand after the author approves.

- **The tab.** The web client pointed its `rel="icon"` at `app/icon-192.png`: the character on an
  opaque cream square, so every tab showed the square. `tools/art/icons.py` now derives both
  products' sets from the one master (`design/art/assets/alpha/ducter_idle.png`): a transparent
  favicon at 16/32/48 in an `.ico` plus named 32/48 PNGs, and the app icons stay opaque. The
  manifest gains `maskable` 192/512 tiles with the character inside Android's 80% safe zone. The
  site's `favicon.ico`/`icon.png` had the same fault in a quieter form (the 16 px frame was cut to
  its edges, and the manifest's icons were transparent); both are fixed the same way, its
  manifest icons are now opaque, and `Head.astro` links the new PNGs. `packages/core/src/web.ts`
  serves the new files and answers `/favicon.ico` too, since browsers ask for it whatever the page
  links to. Shots: `.shots/brand/tabs/before-after.png` (16 and 32 px on light and dark chrome,
  before/after, 4× detail) and `.shots/brand/favicons/app-icons.png` (opaque tiles and the maskable
  safe circle).
- **The GitHub card.** `.shots/brand/social-preview.png` is 1280 × 640, drawn by
  `apps/site/scripts/og.mjs --layout social` from positioning.md's Line, the character, one real
  screen of On hand and `ducter.ai`, with at least 40 px of air at the edges. `og.png` was redrawn in the
  same composition and `Head.astro`'s alt and `?v=7` follow. The 400 px thumbnail
  (`.shots/brand/social-preview-400.png`) still reads the line; the screen is proof, not body copy.
  **Superseded 2026-11-28: the card is now a 2560 × 1280 full-colour PNG and `og.png` is
  `?v=8`; see the last section.**
- **The description and topics.** The proposal is `.shots/brand/description.txt`: the Line (116
  characters) instead of the 334-character paragraph, and 20 topics (the old 15 plus `deepseek`,
  `self-hosted-ai`, `open-source`, `privacy` and `homelab`; nothing dropped). positioning.md's
  GitHub section now states the 150-character ceiling.
- **The README.** D681 (2026-11-29) replaced D641's outline: the first screen is the promise and
  the Line, the lede, and the whole-product hero (a Mac and a phone, light and dark,
  `.github/readme/hero-{light,dark}.webp`); then *How it goes* second (the character's faces),
  *Why Ducter* (five points, attention to memory), *What it can reach* (twelve clay-art cards),
  *Get it* (one install line, then the other paths), *Ducter is for you if*, *Under the hood*
  (the footer's anchor, in visitor words), *Privacy*, *Docs* (every user-docs link to the site),
  *Contributing* and *License*. No `OAR`, no `Log`, no harness vocabulary, no rosters and no
  `docs/*.md` links; `bun scripts/check-links.ts` and `scripts/readme.test.ts` hold all of it.

## 2026-11-28: the social card at 2x, full colour, no squeeze (D641; D641's card revised; D53, D75, D346, D414)

The author looked at `.shots/brand/social-preview.png`: 「这个图设计不够优雅，细节压缩失真」. The causes
were in the pipeline, not only the screen: `og.mjs` rendered at deviceScaleFactor 1, then squeezed the
PNG to a palette under 400 KB, and the screen was a crop of a *downscaled* WebP (`many-light.webp`).
The fix is at each cause. The lead's review of the first crisp A then fixed the remaining details:
the screen crop keeps ~29 px at 1x above the app's head line (so the head line and its character are
whole, as in the app); the second line is Instrument Sans 400 in `--ink-2`, 0.45× the headline at 1.4
line-height; the left character is 80 px tall beside `ducter.ai` in a signature row; the headline cap
and the screen top share one line while the signature baseline shares the screen bottom; the frame top
is cropped below the app header's hairline, and its bottom has the same ~29 px below the last row.

- **Render at 2x, keep full colour.** `og.mjs` now always renders at deviceScaleFactor 2. The social
  card is saved at **2560 × 1280** (1280 × 640 CSS at 2x) as a full-colour PNG, no palette and no
  lossy step: **266 KB**, so no JPEG fallback was needed. The site's `og.png` is rendered at
  **2400 × 1260**, downsampled to 1200 × 630 with Lanczos, and saved full colour: **277 KB**, under
  the 400 KB test and the 1 MB GitHub cap. It is linked as `og.png?v=8` so X and Slack fetch it
  again.
- **One real 2x screen, not a WebP crop.** `apps/site/public/shots/onhand-2x.png` is a fresh
  2880 × 2000 PNG (348 KB) of the web client, captured with `DEMO_STATE=one DUCTER_PORT=7993
  DUCTER_DATA_DIR=<scratch> DEMO_LANG=en bun apps/web/demo-onhand.ts`, then headless Chrome at
  1440 × 1000 with `--force-device-scale-factor=2` and a fresh profile. It shows one thing that
  needs you, two at work and one done: the promise, calm. The social layouts crop the main column
  (no project rail, no task-detail panel, no empty header strip) at native resolution; the screen
  is never upscaled. The character comes from its 1024 px master
  (`design/art/assets/alpha/ducter_done.png`), trimmed at render time; the text is live HTML in
  Bricolage and Instrument Sans, never a screenshot.
- **Three compositions, one chosen.** All at 1280 × 640 CSS / 2560 × 1280 PNG, the 96 px outer grid, one
  flat warm ground, one clay screen with the site's radius and shadow, and no overlap:
  - **A** (chosen, `.shots/brand/social-candidates/a.png`, 266 KB): the headline and its second
    line on the left, a small character beside `ducter.ai` in a signature row at the bottom, the
    screen on the right. The second line is Instrument Sans 400 in `--ink-2`, 0.45× the headline at
    1.4 line-height; the screen keeps ~29 px at 1x above its head line and ~29 px below its last
    row, and shares the headline's cap line at the top and the signature row's baseline at the bottom. Message first, proof second;
    two columns on one 96 px outer grid.
  - **B** (`.shots/brand/social-candidates/b.png`, 330 KB): the mirror, screen left and line right.
    The detailed UI leads, then the words; the eye starts on the busiest object.
  - **C** (`.shots/brand/social-candidates/c.png`, 291 KB): a diagonal with a large character top
    right and a wide screen below. The huge mascot pulls attention away from the line and the screen
    is smaller; the least calm of the three.
  At 400 px (`a-400.png`, `b-400.png`, `c-400.png`) A reads the line first and keeps the screen as a
  quiet second; B still reads but asks the eye to parse the UI first; C's screen text disappears and
  the mascot dominates. A also wins the UI bar: one alignment grid, one accent (the orange clay and
  the one needs-you card), no gradients or glows, nothing touching, and the screen's shadow is the
  only decoration. The chosen card is `.shots/brand/social-preview.png` (266 KB, 2560 × 1280 PNG);
  the 400 px check is `.shots/brand/social-preview-400.png`.
- **The site's og.png.** The same pipeline faults were fixed: it is now 2x-rendered and
  full-colour, and the existing composition and `hero-light.webp` are unchanged. The 1:1 crops
  (`a-crop-type.png`, `a-crop-screen.png`, `a-crop-top.png`, `a-crop-bottom.png`) show the UI text, the
clean frame top and the bottom padding at native pixels, with
  no halo or palette banding.
- **Not applied to GitHub.** The description, topics and upload remain the lead's by hand after the
  author approves. The old og is kept as `.shots/brand/og-before.png` for comparison.

## 2026-11-29: the hero is one centred column, and the Codex coin gets a plate (D681; research/251)

The lead's review of D681's home found two visible faults. The whole-product figure was right, but
the copy still sat in a left column beside a wide picture, so the first screen read as two halves;
and the Codex coin, whose knot is near-black, disappeared on a dark card. The home now has one
column from 900 up: the headline, its quiet second line, the lede, the two buttons and the trust
line are centred over the picture, which runs full width under them; the running text keeps a ~60ch
measure (lede 32em, trust 36em, balanced at 1240/1440) and the phone's 390 column stays
left-aligned, unchanged. The Codex coin keeps its mark as drawn and sits on a soft paper disc
(`--coin-plate`) in dark only, on the home's agents card and *No lock-in* card and `/download`'s
`.dl-coins`; light is untouched. Checked with `bun run build`, `bun test apps/site scripts` (89
pass / 0 fail), `bun scripts/check-links.ts` (791 files), and `.shots/site251/v3/`: the hero at
390/1240/1440 light and dark, the agents card at 1240 in both papers, and `/download`'s coins at
2x (every image under 4096 px); geometry at 320, 390, 1240 and 1440 found 0 card overlaps, 0
horizontal scroll and 0 visible elements past the viewport.

## 2026-11-30: the product in the first screen (D718; amends D681's hero)

The author's screenshot of the live home at about 1900 × 1000: the headline, its quiet line, the
two-sentence lede, the buttons and the trust line stood above the product, so the Mac and phone began
at ~87% of the window and barely showed. The centred hero over the whole product (D681) stays; the
copy above it is now only the promise, its quiet line and the two buttons. The promise sets one
sentence per line (`Hand it ten things.` / `Hear back only what needs you.`, the copy column widened
to 64em from 900 up), the gap to the picture is a step smaller (`clamp(36px, 3.5vw, 52px)`, the
picture carries its own paper margin around the Mac), and the top padding follows the viewport's
height too (`clamp(24px, min(5vw, 6vh), 64px)`). The lede and the trust line, word for word, open
**How it goes** under its heading (lede at 42em, trust balanced at 40em). The headline's size, the
picture and the phone's left-aligned column are unchanged. Top of the product picture, before → after
(CSS px, % of the viewport's height): 1280 × 720 782 (109%) → 405 (56%); 1440 × 900 803 (89%) → 435
(48%); 1512 × 982 803 (82%) → 442 (45%); 1728 × 1117 803 (72%) → 447 (40%); 1920 × 1080 803 (74%) →
447 (41%); 390 × 844 683 (81%) → 380 (45%). At 1440 × 900 about 84% of the Mac window is in the first
screen, at 1280 × 720 about half. `apps/site/test/copy.test.ts` now holds the order: in the hero,
only the `<h1>` and the buttons come before the picture, and How it goes carries the lede and the
trust line. Shots: `.shots/site-hero/{before,after}/` (the five desktop viewports in light and dark,
and 390 × 844).

## 2026-11-30: the promise beside the product (D-PENDING; replaces D718's centred hero from 1000 px)

The author asked to re-examine the home ("我记得我们官网曾经 hero 是左右的？… 别忘了我们之前对网站的一些讨论"),
saw the centred hero (A) beside a left/right one (B), and left the call to us ("追求极致，你来定"). B won:
at 1440 × 900 A showed about half the Mac, B shows the whole Mac and the phone with the promise beside
them. The words, their order and the trust line's place are D718's, held by `copy.test.ts`.

- **Layout from 1000 px.** A left column as wide as "Hand it ten things." at the headline's size
  (`--h1` 40–60 px; the promise sets as three short lines), the idle clay character (96 px, blinking,
  still under reduced motion) on top, then the quiet line and the two buttons. On the right, the
  Mac's window (`many` under a drawn title bar) and the phone (`errand-phone`) in front of the Mac's
  sidebar.
- **One line, top.** The character's head, the top of the column, is the window's top edge.
- **The phone hides nothing that reads.** Its right edge is 17% into the window (just past the sidebar's
  rule) and its top is the first Needs-you card's top, so every sidebar row left in view is whole.
- **The bleed.** The window's width is set from where it starts so the page's right edge falls in the
  gap between the Needs-you cards and the peek (72% of the window): never through a card. Only a very
  short screen narrows it by its height. From 2100 px, where that window would pass 1360 px, the whole
  window stands inside the page, 64 px from its right edge.
- **Caption** under the window, from the Needs-you cards' left edge, beside the phone's foot.
- **Below 1000 px** it is D718's narrow hero exactly: the promise and the buttons, then `whole` (the
  Mac and the phone in one paper frame, uncropped) with its caption full width under it. Between 641
  and 999 the side-by-side window would be smaller than the phone, so 1000 is where B begins. Neither
  figure's pictures load eagerly, so the one hidden at a width is never fetched.

Measured (CSS px, light): 1280 × 720 window 107–650, phone foot 692, caption to 703; 1440 × 900
118–654, foot 742; 1920 × 1080 128–782, foot 904; 390 × 844 as D718 (the framed picture from 380). No sideways
scroll at any width. *For what you build* shows `task-open` now, so no screen on the home repeats.
Shots: `.shots/site-review/final/`, compares in `.shots/site-review/compare/final-*.png`.
