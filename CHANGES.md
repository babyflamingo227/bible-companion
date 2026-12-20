# The Bible Companion: v11 (2026-12-19), day/night switch

- Top bar: new one-tap moon/sun button (`data-themeflip`) beside music; flips Light/Dark, saves to the same "theme" setting as More → Appearance, follows System changes. `flipUi()` in app.js.
- Night mode: two shooting stars drift across the starry sky (CSS `.shoot`, hidden in light mode and with reduced motion), matching Selah.
- `?v=10` → `?v=11` in index.html, about/404/privacy pages and sw.js; sw `V` = "bc-v11-2026-12-19".
- Deployed as https://bible-companion.everyday-studio.workers.dev/ (Worker on the bachelor5383 Cloudflare account; serves the changed files and passes everything else through to bible-companion-dev.pages.dev). The Vercel and bible-companion-dev Pages copies are unchanged.

# The Bible Companion: v8 (2026-12-19), About page

Nothing has been deployed.

- New `/about.html` + `/css/about.css`: landing page in a light twilight look (pastel dusk sky with soft stars, frosted glass cards, glossy buttons, the app's 8 s sheen). Dark mode uses the app's night sky. Honors the app's saved theme through `theme.js`. No inline scripts, all assets self-hosted.
- Six screenshots in `/img/landing/*.webp` (540×1169), converted from the repo's `review/*.png`.
- More tab → About section: new "About The Bible Companion" row linking to `/about.html`. The no-JS static welcome in index.html now links "About".
- New deep link `/?journey=<key>` (pic, anx, grf, hop) opens that journey; the about page's journey cards use it. `?tab=peace` still works.
- `?v=7` → `?v=8` in index.html and sw.js; sw `V` = `"bc-v8-2026-12-19"`; `/about.html` and `/css/about.css?v=8` added to `FILES` (the landing webp images are not precached).

# The Bible Companion: v7 (2026-12-19)

The build is a complete mirror of the live site (https://bible-companion-dev.pages.dev/) with four additions. Nothing has been deployed.

## Versioning
- `?v=6` became `?v=7` in index.html and sw.js.
- sw.js `V` is now `"bc-v7-2026-12-19"`.
- `/img/og-share.jpg` is added to sw `FILES`.
- The new `/bible/**` book files are deliberately left out of `FILES` (see section 4).

## 1. Link previews (index.html)
- Added a canonical link: `https://bible-companion-dev.pages.dev/`.
- Added Open Graph tags: `og:type` website, `og:site_name`, `og:title`, `og:description` (the existing meta description), `og:url`, `og:image` with type, width, height and alt text, and `og:locale` en_US.
- Added Twitter `summary_large_image` tags with the same title, description and image.
- New file `/img/og-share.jpg` (1200×630, 62 KB). It is a crop of `hero-sunrise.webp` with a soft scrim, plus the app name and tagline set in the app's own Fraunces font, made with ImageMagick.

## 2. No-JavaScript fallback and crawler-readable content
- The old one-line `<noscript>` is replaced by a static `<section id="static">` inside `<main>`. It holds:
  - the app name
  - a one-line purpose
  - Psalm 34:18 (KJV)
  - a note that the features need JavaScript (inside `<noscript>`)
  - the 988 Suicide & Crisis Lifeline line ("call or text 988"), plus 911
  - a privacy link
- Crawlers see this content in the HTML source.
- `theme.js` adds a `js` class to `<html>` before first paint. The CSS hides `.static` when that class is set, so JavaScript users never see a flash of it.
- Without JavaScript, the empty tab bar, the navbar buttons and the now-playing bar are hidden.

## 3. Verse highlights and notes (Bible reader and "Kept close")
- Each verse in the reader can now be focused and acts as a button: `role="button"`, `tabindex="0"`, `aria-expanded`. Tap it, or press Enter or Space, to open a small panel under that verse.
- The panel has three soft colors (Sage, Gold, Sky; each a labeled button with `aria-pressed`), "No color", a labeled note field (500 characters max), Save note, Delete note and Close. Escape also closes it.
- Focus moves into the panel when it opens, and returns to the verse when it closes.
- Highlighted verses show their color. Verses with a note get a dotted underline and a small pen mark, and screen readers hear text such as ", Gold highlight, has a note".
- Storage uses the existing `ld`/`sv` helpers under the localStorage key `hl`. The format is `{"<USFM>.<chapter>:<verse>": {c, n, r, t, tr, d}}`. Highlights are keyed by verse, not by translation, so they show in both KJV and WEB.
- The More tab ("Kept close") has a new "Highlights & notes" section under Saved verses, newest first. Each item shows the color, reference, translation, verse and note, with these buttons:
  - Open: jumps to the verse in the reader and opens its panel
  - Share
  - Remove: asks to confirm when the item has a note
- Colors have separate light and dark values (CSS variables `--hl-sage`, `--hl-gold`, `--hl-sky`). These follow both the System setting and the in-app Light/Dark choice.
- Highlights need verse-by-verse text. That covers KJV and WEB and the offline download, but not the YouVersion plain-text path, which is only used when a server key is set.

## 4. Download a whole translation for offline reading (Bible tab, "Read offline")
- One button downloads every chapter of the version currently selected (KJV or WEB). The card shows progress ("Saving Genesis (3 of 66 books done)…" plus a progress bar), and has Pause, Resume and Remove download.
- **Source change, approved by the owner:** bible-api.com's terms say "Do not use this API to download an entire bible" and limit use to 15 requests per 30 seconds. So the text now ships with the site as one JSON file per book:
  - `/bible/kjv/<USFM>.json` and `/bible/web/<USFM>.json`, 66 books each
  - built from seven1m/open-bibles, the same public-domain data bible-api.com serves
  - verse text checked identical to bible-api.com for Genesis 1, John 3 and Psalm 3 (KJV) and Genesis 1 and John 3 (WEB), after the app's existing whitespace cleanup
  - built by `../tools/build_bundles.py` (kept outside the build so it is not deployed)
  - five WEB verses that are empty in the source (omitted verses such as Acts 8:37) are left out
- **Storage change, approved by the owner:** a whole translation is about 4.3 MB of text. That nearly fills the roughly 5 MB localStorage limit (about 5.2M characters in Chromium, less in iPhone Safari), which would stop journal, saved-verse and highlight saves from working.
  - Downloaded books are kept in their own Cache Storage, `bc-bible-v1`.
  - The download writes only a small progress key, `dl` (`{kjv:{n,at}, web:{n,at}}`), to localStorage.
  - The reader now checks, in order: localStorage `ch:<tr>:<id>` (unchanged), then the downloaded book, then the network (unchanged).
  - Normal chapter reading still uses bible-api.com exactly as before.
- **Polite and resumable:**
  - Books download one at a time with 150 ms between them.
  - A 429 or 5xx response is retried up to 5 times with backoff (honoring `Retry-After`, capped at 60 s).
  - The book counter is saved after each book. Pause, closing the app, or a dropped connection all resume from the next book.
  - Going offline or running out of storage pauses the download with a plain message.
  - `navigator.storage.persist()` is requested to make it less likely the browser clears the data on its own.
- Remove download deletes that version's books from `bc-bible-v1` and clears its progress. Chapters read the normal way stay saved.
- The storage note in the card says about 4.4 MB (KJV) or 4.3 MB (WEB), kept by the browser, free with no account, and that the journal, saved verses and highlights are stored separately and not affected.
- sw.js changes:
  - `activate` keeps `bc-bible-v1`, as it already does for `bc-media-v1`
  - `/bible/` requests pass straight to the network, so the 4 MB isn't stored a second time in the versioned cache
  - the book files are not precached in `FILES`, because adding about 8.6 MB to every install and update would be heavy for users who never download
- Added size: `/bible/kjv` is 4,354,638 bytes; `/bible/web` is 4,240,297 bytes. Together that is about 8.6 MB uncompressed and about 2.6 MB with gzip/brotli. The largest file is `kjv/PSA.json` at about 0.24 MB.
- Downloaded chapters fix one-chapter books (Obadiah, Philemon, 2 John, 3 John, Jude). The live reader asks bible-api.com for "jude+1", which returns only verse 1. The downloaded book has the full chapter.

## Not changed
- `premium.js` is byte-for-byte unchanged. Everything stays free.
- data.js, devotionals.js and lines.js are unchanged apart from the version query string.
- privacy.html and 404.html are unchanged.

## Tests (Chromium headless shell 161, 390×844, served with `python3 -m http.server`)
- `node --check` passes for every js file and sw.js.
- A case-insensitive search of the build for the old assistant brand name returns nothing.
- Results:
  - The static section is hidden with JavaScript on and readable with it off.
  - John 3 loaded with 36 verses.
  - Clicking verse 16 opens the panel with focus on the first color. Choosing Gold, typing a note and saving it gives the verse the classes `vs hl-gold hasnote`, closes the panel and returns focus to the verse.
  - Keyboard: Enter on verse 17 opens the panel, Enter on Sage highlights it, and Escape closes the panel and returns focus.
  - "Kept close" shows both items with the note. Open goes back to John 3:16 with the note filled in.
  - KJV download: paused at 6 books, showed "Resume" after a reload, and finished all 66 books in about 12.5 s on localhost. `bc-bible-v1` held 66 entries and localStorage used about 9K characters.
  - With bible-api.com and /api/yv blocked, Jude 1 opened with 25 verses and Psalm 119 with 176, both from the download. Remove download left 0 entries.
  - A full WEB download worked and John 3 then opened offline as WEB.
- Console: no page errors. The only console error is the 404 from `/api/yv` (the YouVersion proxy function does not exist on a static local server). This is expected and is handled by the existing code.
- Screenshots are in `/workspace/deploy/bible-companion/shots/` (01 to 10).

## Notes and known issues
- The words "pill" and "doctor" were already in the live files: a CSS comment ("floating glass pill") and privacy.html ("your doctor"). The Bible text also contains "doctor(s)", "pilled", "pillar" and "pillow". None were added by this change, and the existing ones were left alone.
- In the test sandbox, headless Chromium's requests to bible-api.com failed CORS (curl gets `access-control-allow-origin: *`). The test passed those requests through Playwright and added the header. This is an environment quirk, not an app change.
