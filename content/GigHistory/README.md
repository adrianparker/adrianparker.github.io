# Gig History — source file contract

Five files in this directory feed the Gig History page, each with a
different owner:

- **`gig-history.md`** — the gig data, one row per gig. **Edited by hand by
  Adrian.** This is the file to update to add a gig; nothing else in this
  directory needs to change for that, unless the gig is at a venue with no
  matching row in `Locations.md` yet (see below).
- **`Locations.md`** — the Country/City/Venue → coordinates lookup the
  Statistics map view joins against. **Edited by hand by Adrian** when a new
  venue needs a pin; see "The map view's location lookup" below for the join
  rules.
- **`setlist-songs.md`** — every song played at a gig with a setlist.fm
  setlist, one row per song. **Built by asking Claude to "refresh setlist
  songs"** (via the setlist MCP tool) rather than edited by hand; see
  "Setlist songs" below.
- **`gig-history.html`** / **`gig-history.css`** — the app shell (filters,
  table, sort/search JS, styling, and the map view). **Written by the Gig
  Tracker agent, not by hand**, and only touched when the UI itself changes.
  Their embedded `let GIGS = [...]` line is a placeholder — it is overwritten
  at every build with data parsed fresh from `gig-history.md` and joined
  against `Locations.md`, so it does not need to be kept in sync. The
  `let SETLIST_SONGS = [...]` line just below it is the same kind of
  placeholder, overwritten at every build from `setlist-songs.md`.

adrianparker.com rebuilds the page at `/Gig-History/` from all five on every
build, so whatever they say at build time is what gets published.

`index.njk` is the site's own wrapper and is **not** agent-owned — don't write
to it.

## The data file format

`gig-history.md` is a markdown table with a header row and separator row,
followed by one data row per gig, most recent first:

```
| Date | Show | Category | City | Country | Venue | Notes | Association | Setlist.fm ID |
|---|---|---|---|---|---|---|---|---|
| 2026-06-27 | Hadestown: Teen Edition | Theatre | Paraparaumu | New Zealand | Coastlands Theatre | | | |
```

All nine columns are required on every row (leave a column blank rather than
omitting it — see the `Notes`, `Association` and `Setlist.fm ID` columns
above).

`Show` and `Association` are comma-separated lists of artist names, split on
the client side (`splitPerformers` in `gig-history.html`). An artist name that
contains a literal comma (e.g. "Does It Offend You, Yeah?") must have that
comma escaped as `\,` so it isn't mistaken for the list separator — see the
2010-11-11 and 2010-07-24 rows for examples.

Free text before the header (a title, a description paragraph) and
after the table (notes) is ignored by the parser in `lib/gig-history.mjs`;
only lines starting with `|` after the header count as rows. A row with the
wrong number of columns — too few or too many — fails the build rather than
being silently dropped, so a mistyped row can't make a gig quietly vanish
from the site.

`Setlist.fm ID` holds one `Artist Name:id` pair per performer who has a
setlist for that specific show, comma-separated the same way as
`Association` — blank when no performer has one. It is parsed into each gig
object as `setlistfmId` and rendered as a "Setlist" chip next to that
performer's name; clicking it shows the setlist.fm setlist image. It has no
`<th>` and isn't part of the `applyFilters`/search key lists — it only drives
the chip.

An id may carry a trailing `:empty` suffix (e.g. `34b29cb:empty`), meaning
the setlist.fm setlist exists but has no songs listed yet. The chip is
suppressed for an `:empty` id so visitors aren't sent to a page with nothing
to see, but the link itself stays in the data — remove the `:empty` suffix
once setlist.fm has songs for it, rather than re-adding the id from scratch.

## The map view's location lookup

The Statistics panel always shows a map (Leaflet + OpenStreetMap tiles — no
API key, so no secret to protect on this public static site), at one of
three zoom levels depending on the active filters: country-level pins (one
per country) when no Country, City or Venue filter is active; city-level
pins when a Country filter is active but no City or Venue; venue-level pins
once a City or Venue filter narrows things further. All three pin styles are
identical — clicking a pin sets the corresponding Country, City or Venue
filter. It needs `lat, lng` for each gig at each level, which
`content/_data/gigHistoryApp.mjs` resolves per row via `lib/locations.mjs`:

1. an exact Country/City/Venue match in `Locations.md` with numeric
   coordinates — used as-is, for the venue-level pin.
2. that Country/City's own blank-Venue row (the city-centre pin) — used for
   the city-level pin, and as the venue-level fallback when there's no exact
   match.
3. that Country's own blank-City, blank-Venue row (the country's own
   coordinates) — used for the country-level pin.
4. failing all of the above, the gig is skipped from the map and the build
   prints a warning naming the missing Country/City/Venue, so a stale
   `Locations.md` is caught rather than silently wrong.

Adding a gig at a venue with no row in `Locations.md` still builds fine — it
just falls back to step 2, or drops out of the map entirely if the city
itself has no row either. Add a `lat, lng` row for the venue (or a street
address, which the join treats the same as no coordinates — geocode it by
hand, there's no build-time geocoding step) to get it its own pin.

The map itself is vendored from `node_modules/leaflet` (see
`eleventy.config.mjs`'s passthrough copy to `/vendor/leaflet.js`/`.css`), not
loaded from a CDN — same reasoning as Pure.css and Bebas Neue there. Because
of that, the map view only renders when the page is actually served
(`npm run serve` or the built site) — opening `gig-history.html` via a bare
`file://` double-click won't resolve `/vendor/leaflet.js`, the same
limitation the Reload button's `fetch()` already has.

## Setlist songs

`setlist-songs.md` is a markdown table — one row per song — sourced from the
setlist.fm setlists that `gig-history.md`'s `Setlist.fm ID` column points at
(see "The data file format" above). It powers the "Songs heard live"
statistics card: with the Statistics panel open and the Show filter narrowed
to a single performer, the card lists every song from that performer's
visible gigs' setlists, with how many of those gigs included it, sorted by
count then title. The card is hidden entirely — no "no song information"
placeholder — when that performer's visible gigs have no setlist songs at
all, and it never shows when more than one performer (or none) is selected,
since there is no single performer's setlists to count against.

```
| Setlist.fm ID | Performer | Date | Song |
|---|---|---|---|
| 2358f4bb | Shihad | 2025-03-16 | Factory |
```

A literal `|` in a song or performer title is escaped as `\|`, the same
convention `gig-history.md`'s `Setlist.fm ID` column uses for a literal comma
in a name. An id that was looked up and returned zero songs is still kept as
a row with a blank Song cell, so a refresh knows not to re-fetch it; add rows
by hand only to correct a bad title, never to fabricate a setlist.fm id.

**Refreshing:** ask Claude to "refresh setlist songs". It reads
`gig-history.md`'s `Setlist.fm ID` column, finds every id not already
present in `setlist-songs.md` (so a partial file just picks up where it left
off), looks each one up via the setlist MCP tool, and appends the new rows.
This is a data-collection step done by Claude directly, at your request —
the site's own build never calls out to setlist.fm, so publishing the blog
never depends on that service being up.

`lib/setlist-songs.mjs` parses this file and turns it, together with the
currently visible gig rows for a performer, into the songs/counts the card
renders — see its own header comment for the exact matching rules (a gig's
`Setlist.fm ID` can hold one id per performer on the bill; only the id for
the performer currently selected counts). `gig-history.html` mirrors that
same logic inline (see `songsHeardLive` there) rather than importing the lib
module, the same way it already mirrors `lib/setlist-ids.mjs`'s
`parseSetlistIds` as `splitSetlistIds` for the chip — this is a standalone
single-file app with no bundler to import lib code with at runtime.

## How the embed works

`content/_data/gigHistoryApp.mjs`:

1. parses `gig-history.md` via `lib/gig-history.mjs`, resolves each gig's
   coordinates against `Locations.md` via `lib/locations.mjs`, and splices
   the result into `gig-history.html`'s `let GIGS = [...]` line
2. fills the empty `#tbody` and `#subtitle` with every gig as plain HTML, so
   the list is there without JavaScript (`renderGigRows` in
   `lib/gig-history.mjs`). The app's own script replaces both on load. Keep
   those two elements empty in the source: the build fails if either moves
3. hands the result, plus `gig-history.css`, to `lib/embed-app.mjs`, which:
   1. takes the contents of `<body>` and throws the `<head>` away
   2. moves the reload controls into a hidden container (see below)
   3. gives every `<button>` an explicit `type="button"`, which the site's
      HTML validation requires — you don't need to write it, but it's
      harmless if you do
   4. drops the `:root`, `html` and `body` rules from the CSS
   5. prefixes every remaining selector with `.gig-history-app`
   6. re-declares the app's custom properties in terms of the site's theme
      tokens
   7. inlines the result into the page

None of the four source files is served. There is no
`/GigHistory/gig-history.html`, `/GigHistory/gig-history.md` or
`/GigHistory/Locations.md`.

## Rules to follow

**Keep it a standalone document.** A full `<!DOCTYPE html>` page that opens and
works on its own, with everything the app needs inside `<body>`. The `<head>` is
discarded — a `<title>`, a `<link>` to `gig-history.css`, a `<meta>` are all
fine to have, they just don't come along.

**Colour only through custom properties.** Declare them in `:root` in
`gig-history.css` and use `var(--name)` everywhere else. A literal `#1c2029` or
`rgba(...)` outside `:root` cannot follow the light/dark toggle — it renders,
but stays one colour in both themes. The build prints a warning naming each one
and a test fails, so these get caught, but it's better not to write them.

The properties currently mapped to site tokens:

| Property | Used for |
|---|---|
| `--bg` | page background |
| `--panel` | panel and table background |
| `--border` | rules and borders |
| `--text` | body text |
| `--muted` | secondary text |
| `--accent` | links, highlights |
| `--row-alt` | alternating row tint |
| `--row-hover` | row hover |

Adding a new property is fine — say so and it gets a token. An unmapped one
just keeps whatever `:root` gives it, which won't theme.

**Don't style `body` or `html`.** Those rules are dropped, because on the site
the app is one section of a page rather than the whole document. Page-level
padding, background and font belong to the site. Put anything you need on your
own wrapper element instead.

**Don't set `font-family`.** The site's fonts apply. Sizes, weights and spacing
are yours.

**Don't fetch sibling files at runtime.** `fetch("gig-history.md")` works when
the app is opened from a folder but not on the site, where that file isn't
published. The gig data has to be baked into the HTML — the current
`let GIGS = [...]` approach is right. The Reload button and its file picker are
kept for local use but moved into a hidden container on the site, so their
elements still exist for `getElementById` and simply can't be seen or clicked.

**Give one `<h1>`.** It becomes the page's heading, and the site adds none of
its own. More than one fails a test.

**Look up elements defensively where you can.** Top-level
`document.getElementById("x").addEventListener(...)` throws and kills the rest
of the script if `x` ever goes away.

## Known nits worth fixing

- The Date column wraps to two lines (`2026-` / `06-27`) at desktop width,
  because the site page is narrower than a full browser window. A
  `white-space: nowrap` on the date cell would fix it.
- Mobile is not handled yet — deliberately out of scope for now.

## Checking your work

From the repo root:

```bash
npm run test:smoke
```

The `Smoke Tests - Apps` section asserts the embed contract directly: the app
renders, the data is inlined, the reload controls are unreachable, every
selector is scoped, and no literal colour survives.
