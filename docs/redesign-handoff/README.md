# Site redesign: design handoff

Rebuild adrianparker.com's layout, lists, article pages and type to match the approved "Round 4" design: a quiet pinned sidebar, one merged list with page numbers, a narrower column in Zilla Slab, and a new portrait.

Adrian approved Round 4 on 29 December 2026. Nothing here has been built yet.

| File | What it is |
|---|---|
| `README.md` | This spec. Where it and the design files disagree, this file wins. |
| `IMPLEMENTATION-PLAN.md` | Seven pull requests, in order, each with its checks. |
| `screens/` | Screenshots of the approved pages. **Look at these first.** |
| `design/r4.css` | The design's stylesheet: every size, colour and space. |
| `design/R4-*.dc.html` | The approved pages. `R4-Phone-*` and `R4-Light-*` only wrap these, so they aren't copied here. |
| `assets/` | The two portrait files to put in `static/img/`. |

The live canvas is <https://claude.ai/code/artifact/a9dd9318-6ed8-4180-abe4-b1992162f000> and the review behind it is <https://claude.ai/artifact/8ZPNCbpx2UPZgxuKsTkyUU>. Both belong to Adrian, so ask him for access if you can't open them. Rounds 1 to 3 on the canvas are superseded.

### About the design files

`{{ … }}`, `<sc-if>`, `<sc-for>`, `<dc-import>`, `<x-dc>` and `class Component extends DCLogic` belong to the design tool. **Don't copy them into the site.** Read the files for structure, wording and values. In particular:

- The files use inline `style` attributes. The site can't: they would break its CSP.
- The files use their own colour names. Use the site's tokens; the mapping is below.
- Page numbers are buttons in the mockup. On the site they are links to real pages.
- The gig photos aren't included, because photos never go in this repo. The screenshots show how they sit. The grey "Setlist image from setlist.fm" box in them stands in for the real image, which stays as it is.
- `R4-App.dc.html` shows the frame around Gig History. **The app itself doesn't change**, even where the mockup's copy of it looks different.

---

## Repo rules that apply

Read `CLAUDE.md` and `CLAUDE-code.md` first. The ones that matter most here:

- Every change goes on a branch and up as a PR. **Never push to `master`, never merge.** A merge is live within minutes and there is no staging site.
- New JS in `lib/` needs unit tests. Coverage stays at 100%.
- One stylesheet, `static/index.css`. No `style="…"` attributes.
- Ask Adrian questions one at a time, with options and a recommendation.
- Serve each PR locally for him before calling it done. Regenerate visual baselines only when he says yes.

---

## Layout

One 96px module sets every horizontal measure, and the light theme's graph paper uses the same module, so its lines meet the columns.

### Desktop (48em and up)

| Part | Expanded | Collapsed |
|---|---|---|
| Page padding, top and sides | 48px | 48px |
| Sidebar | 192px | 48px |
| Gap to the content | 96px | 48px |
| Text column | up to 576px | up to 576px |

- The page stays left-aligned. Space left over on a wide window stays empty on the right.
- App pages use a 48px gap in both states, and the app takes all the remaining width.
- `<main>` before the sidebar in the source on content pages, and the reverse on app pages, stays as it is (#254, #255).
- **Not drawn:** from 48em to 60em, use a 48px gap instead of 96px so the text column doesn't get too narrow.

### Pinned sidebar

The sidebar must never move while the page scrolls, at the top or the bottom of the page. Two things make that work:

- Its sticky `top` equals the page's top padding, so it is already in its stuck position at scroll 0. In `r4.css` that is `top: 44px` with a 4px margin and padding, which leaves room for focus outlines.
- The space at the foot of the page belongs to the **content column**, not the layout. Today's `#layout { padding-bottom: 5em }` has to go, or the sidebar slides up at the end.

In a window too short for the sidebar, it scrolls by itself (`max-height: calc(100vh - 44px)`), with its scrollbar hidden as now.

### Phones (below 48em)

See `screens/phone-*.jpg`. A single column with 20px side padding and 14px at the top.

- **Row 1:** 44px portrait (links home, empty alt), site name at 27px, and a 44px icon-only theme button at the right edge. About leaves the small portrait out.
- **Row 2:** the five sections at 20px, 18px apart, with a 1px `--color-rule` line under the row. The current one has a 3px accent underline. This underline is on phones only.
- No counts, no Collapse, no external links in the header. The external links are in the footer.
- **Not drawn:** below 360px wide, use a 12px gap so the five sections fit at 320px without scrolling sideways.
- **App pages keep today's phone bar and push-down sheet** (`app-nav.njk`). Change its section list to match the new names and order, and nothing else.

---

## Sidebar

Top to bottom. All of it comes from one partial, used by every page.

1. **Portrait**, 192 × 192px, 4px corners, links home.
2. **Site name**, Bebas Neue at 30.8px, 14px below. It is exactly as wide as the portrait.
3. **Sections**, 22px below: All writing, Posts, Gigs, Apps, About. Bebas Neue 21px, 42px tall. All but About have a count at the right, in Zilla Slab 15px `--color-subtle`, taken from the collections.
4. **Links**, 26px below: GitHub, LinkedIn, Spotify, RSS, then Email updates. One under the other, 16px, `--color-subtle`, 32px tall.
5. **Theme and Collapse buttons**, 22px below, side by side, 44px tall.

**Current section:** accent colour only. No line, no background. A section is current on its index, on its numbered pages and on every entry in it. Add `/gigs/artists/…` and `/gigs/venues/…` to Gigs: those pages have no tag, so test the URL. Use `aria-current="page"` on the section's own index and `aria-current="true"` elsewhere. The 404 page marks none.

**Counts** are part of the link, so give screen readers something sensible, such as "Posts, 13 entries".

This replaces the lists of recent and featured entries. The recent and featured collections in `lib/collections.mjs`, their tests and the `featured` front matter are then unused by this change, so remove them. That includes the `featured` notes in `CLAUDE.md` and the `new-post` skill.

### Collapsed

Collapse works on **every** desktop page and is remembered between them, as it is today.

- Keep `localStorage.appNav`, `<html data-app-nav>`, the script in `head.njk` and the `app_nav_toggled` event exactly as they are, so choices readers have already made carry over.
- The portrait shrinks to 48px. The site name, counts, labels and external links are hidden.
- Each section shows a 22px line icon. Copy the five SVGs, and the envelope, from the `ico` spans in `design/R4-About.dc.html`. Each link needs an accessible name and a `title`.
- **Email updates becomes the envelope icon** under the sections, so collapsing never hides the way to subscribe. Posts and gig reviews have no envelope, because they have the form.
- The Theme and Expand buttons stack, 48px square, icon only.
- The separate A/P/G letter rail (`.sidebar-rail`) goes. The same links do both jobs.
- A stored "collapsed" still changes nothing on a phone.
- Without JavaScript there is no Theme or Collapse button, as now.

---

## Type

| Use | Font and size |
|---|---|
| Body text, sidebar, lists, forms | Zilla Slab 20px, line height 1.6 |
| Headings, site name, sections, tags | Bebas Neue, line height 1.1 |
| Article title | 56px |
| Page title (lists, Apps, About, Email updates) | 44px |
| Entry title in a list | 34px, 29px on phones |
| Heading inside an article | h2 28px, h3 23px |
| "More" and "Never miss a post" headings | 24px |
| Date line, captions, counts | 15px |
| Privacy notice | 14px, with a 17px heading |
| App contents | **Arial, exactly as now** |

- Add `@fontsource/zilla-slab`, pinned, and copy three latin files at build time the way Bebas Neue is: 400, 400 italic and 600. Bold text uses 600.
- Fallback stack: `'Zilla Slab', Rockwell, Georgia, serif`. Use `font-display: swap`. Preload the 400 file only.
- The sidebar uses Zilla Slab on app pages too. Only the app's own column stays Arial.
- The global `p, label, th, td … { font-size: 1.2em }` rule reaches into the apps. Scope the new sizes to content pages so nothing inside an app changes size.

---

## Colour

Extend the existing tokens in `:root`, keeping the plain-dark-then-`light-dark()` pattern.

| In `r4.css` | Site token | Dark | Light |
|---|---|---|---|
| `--ground` | `--color-bg-top` and `--color-bg-bottom` | `#2b2b2b` | `#eee8d8` |
| `--text` | `--color-text` | `#cccccc` | `#1e2a3a` |
| `--strong` | `--color-strong` | `#f0f0f0` | `#0f1824` |
| `--accent` | `--color-accent` | `#ff9900` | `#1c4f8c` |
| `--on-accent` | `--color-on-accent` | `#1f1f1f` | `#ffffff` |
| `--subtle` | `--color-subtle` | `#a3a3a3` | `#55606b` |
| `--rule` | `--color-rule` | `#666666` | `rgba(28,79,140,.28)` |
| `--hair` | `--color-hairline` | `rgba(255,255,255,.12)` | `rgba(28,79,140,.18)` |
| `--surface` | `--color-surface` | `#353535` | `#e6dfcc` |

- **The background is one flat colour**, with no gradient. The light theme no longer starts near white. That matters to Adrian: near-white backgrounds are hard on his eyes.
- **Graph paper, light theme only:** 96px squares, 1px lines at `rgba(28,79,140,.14)`, offset 48px 48px. The 19.2px small squares go.
- **No grid behind text.** The content column has a plain `#eee8d8` background reaching 24px past the text on every side. On phones it covers the column only.
- **`--color-muted` is too faint for text in the dark theme** (about 2.5:1). Use `--color-subtle` for small text. Link hover becomes `--color-strong` in text and `--color-accent` in the sidebar and lists. Leave the variable itself, because the EXIF Viewer's stylesheet uses it.
- Buttons with an accent background use `--color-on-accent` text.

Contrast on the flat backgrounds, all of which pass AA:

| Text | Dark | Light |
|---|---|---|
| Body | 8.8:1 | 11.9:1 |
| Accent | 6.6:1 | 6.7:1 |
| Subtle | 5.6:1 | 5.2:1 |
| On an accent button | 7.7:1 | 8.2:1 |

These tokens also colour Gig History and Site Stats. Check both, in both themes, whenever one changes.

---

## Lists

Home, Posts and Gigs are the same list with different entries. Use one shared partial for an entry and one for the page numbers.

**Addresses**

| List | First page | Later pages |
|---|---|---|
| Everything | `/` | `/page/2/` |
| Posts | `/posts/` | `/posts/page/2/` |
| Gigs | `/gigs/` | `/gigs/page/2/` |

- **20 entries a page**, newest first, using Eleventy's own pagination. All plain links, so it works without JavaScript.
- Visible page titles: "Posts and gigs", "Posts" and "Gigs". Home's hidden title goes.
- Later pages need their own `<title>` and description, such as "Posts and gigs, page 2". The build warns about duplicates, and a smoke test fails on them.
- Later pages must be in the sitemap (`addAllPagesToCollections`). Each page's canonical link is its own address, which `head.njk` already does.
- Keep `override:tags: []` in `content/posts/index.njk`. Without it, the list pages list themselves.
- Site Stats sorts pages by address. `/page/2/` and `/gigs/page/2/` would land in "Other", and `/posts/page/2/` would count as a post. Update `sectionOf()` and `sitePages()`, so numbered pages count as the list they belong to.

**An entry**, 48px apart (40px on phones):

1. A **Gig** tag (accent background) or **Post** tag (outlined), the date as "29 Oct 2026", and the reading time as "4 min".
2. The title, linked. For a gig, that is the part of `title` before " @ ", so "Mudhoney". Titles without an "@", such as The Night Before, are used whole. Don't use `headlineArtist`: it's wrong for festivals and the Proms.
3. For a gig, the venue and city, in `--color-strong`.
4. The one-line summary.

No excerpt, no "Read more…", no photos, no rules between entries. `<!-- excerpt -->` markers can stay in the posts.

**Page numbers:** 44px squares, the current one filled with the accent colour and marked `aria-current="page"`. "1 to 20 of 39" sits at the right, or on its own line on phones. With only one page, show just the range.

**Apps** uses the same page title and entry style: title and summary, with no tag, date or reading time.

---

## Articles

### Order on the page

| Gig review | Post |
|---|---|
| Tag, full date ("29 October 2026"), reading time | The same |
| Act (56px), then venue and city (21px) | Title (56px) |
| Hero photo with caption, if there is one | |
| Summary, in italics | Summary, in italics |
| Facts: Headline, Support, Venue | |
| The review | The post |
| Photos from the gig | |
| More gigs | More posts |
| Subscribe form | Subscribe form |
| Privacy | Privacy |

- The `<title>`, structured data and feed keep the full gig title. Only the visible heading is shorter.
- Keep dates in `<time datetime>`.
- **Not drawn, but keep:** "Updated 3 May 2026" for posts with `dateModified`, at the end of the date line; and "Originally published on my old blog" for posts that have it, in 15px subtle text under the summary.
- **Facts** replaces the metadata card with a plain `<dl>` between two rules. Location joins the venue on one line. Keep the links to artist and venue pages, and the Setlist chips with their pop-up. Keep the `or false` guard on support acts, or they inherit the headliner's link.
- **Quotes, the quick-answer box, footnotes and captions** are styled in `r4.css` under `.prose`.
- **The slideshow** keeps its script and behaviour. Restyle it: 4:3 frame, `#111` behind, round 44px buttons, the position ("3 / 11") top right and the caption underneath. `tests/slideshow.test.mjs` must keep passing.
- Images now show at 576px at most. Update `IMAGE_SIZES` in `lib/shortcodes.mjs` to `(max-width: 47.999em) 100vw, 576px`.
- Artist and venue pages and the 404 page weren't drawn. Give them the new column, type and page title, and leave what they say alone.

### What to read next

Gigs lead to gigs and posts lead to posts. This replaces `entry-nav.njk`.

**On a gig**, in this order, leaving out any empty group:

1. **"More from \<act\>"**: other reviews of an act on this bill. One group per act, headliner first. Each line shows the venue and city. If the other entry is named after something else, such as Live Earth, its name comes first.
2. **"More from \<venue\>"**: other reviews at the venue. Each line shows the act.
3. **"More gigs"**: the three nearest by date, earlier or later.

**On a post:** "More posts", the four nearest by date.

- At most three in each act or venue group. Every group reads newest first, with the date at the right.
- An entry appears once on the page, in the first group it fits. Never list the page itself.
- `lib/hubs.mjs` already finds the reviews for an act or venue. Build on it, in a tested function.

Worked examples to test against:

| Page | Groups |
|---|---|
| Mudhoney, Oct 2026 | Meow Nui: Transvision Vamp, Beastwars, Shihad. More gigs: W.A.S.P., The Night Before, Teen Jesus |
| The Datsuns, Mar 2026 | The Datsuns: Underworld, London. San Fran: Teen Jesus. More gigs: Fat Freddy's Drop, Transvision Vamp, Pixies |
| Wine Cork Notice Board | More posts: My Favourite Part…, You're Already Not Dating Her, Cognitive Reframing, Generosity… |

These lists will change as new entries are added, so test with fixed data, not the live collections.

### Hero photo

- New optional gig front matter: `hero: 'IMG_2167'`, a photo's name from that gig's `photos` set. It goes straight after `photos`.
- The build fails if the name isn't in the set, as `{% image %}` does. With no `hero`, show nothing. Never pick one automatically.
- 576px wide, cropped to 3:2 (`object-fit: cover; object-position: 50% 80%`), 8px corners, with its caption from the set. Load it eagerly; the slideshow's first photo can then load lazily.
- The photo stays in the gallery too.
- It becomes the page's social sharing image by itself, because `ogImage()` uses the first image in the content. Add a test for that.

---

## Reading time

Work it out during the build and stop typing it by hand.

- **Rule:** words ÷ 238, rounded to the nearest minute, never less than 1.
- **Count** the words a reader sees in the body. Leave out front matter, comments, code, shortcodes, link addresses and footnotes. `wordCount()` in `lib/structured-data.mjs` does most of this already, but counts footnotes. Don't change what it reports to search engines.
- Show it as "4 min".
- Then remove `readingtime` from every post and gig, `lib/gig-stub.mjs` and its tests, `README.md`, `CLAUDE.md`, and the `new-gig` and `new-post` skills.

About 20 of the 39 entries change. Expected values for a few of them:

| Entry | Now | New |
|---|---|---|
| Mudhoney | 6 | 4 |
| When Grandfather Met the Queen | 13 | 10 |
| World Cup 2010 scam | 16 | 13 |
| Tangalooma Wrecks | 5 | 1 |
| W.A.S.P. | 1 | 2 |

If an entry near a boundary comes out a minute different, trust the build.

---

## Email updates

Every page has one way to subscribe. Never two, never none.

| Page | What it has |
|---|---|
| Posts and gig reviews | The form, at the end |
| `/email-updates/` | The form, as the page's content |
| Everything else, including apps, artist and venue pages and the 404 | An "Email updates" link: in the sidebar on desktop, with the footer links on phones |

Pages with the form have no link.

- **Form heading:** "Never miss a post"
- **Form text:** "I'll reach out when something is new, which isn't often."
- **The page:** title "Email updates". "I write posts and gig reviews. Leave your email address and I'll reach out when something is new, which isn't often." Then the form, then "Prefer a feed reader? Use the RSS feed instead."
- Keep the Mailchimp form's address, field names and hidden bot trap exactly as they are in `subscribe-form.njk`. The visible text must be the field's real `<label>`.
- Put the new page in the sitemap.

---

## About

- Remove the last paragraph, "If you subscribe your email below…", and the two `<br/>` after it. No form here.
- On desktop, the portrait is in the sidebar and isn't repeated.
- On phones, `adrian-parker-about.jpg` floats right of the introduction, 136px wide, with the text wrapping round it. The heading "Contact" clears it. See `screens/phone-about.jpg`.

## Portrait

| File | Size | Used for |
|---|---|---|
| `assets/adrian-parker.jpg` | 550 × 550 | Sidebar, collapsed sidebar, phone header, default sharing image, structured data |
| `assets/adrian-parker-about.jpg` | 427 × 569 | About, on phones |

- These come from the only copy of the photo, which is 427 × 640px. Don't show it wider than about 200px.
- Replace `Adrian-170x158.jpeg` in `eleventy.config.mjs`, `sidebar.njk`, `about.njk`, `tests/smoke.test.mjs` and `tests/exif-viewer.test.mjs`, then delete the old file. Leave `Adrian-low.jpg` alone.

## Privacy notice and footer

- Under a small grey heading, "Privacy". The wording stays as it is.
- **Phone footer:** GitHub, LinkedIn, Spotify, RSS and, on pages without the form, Email updates. One wrapping row, 44px tall. They all have the same hover: accent colour and an underline.

---

## Accessibility

- Everything you can press is at least 44px tall, except the 42px sidebar sections, the 32px sidebar links and the 32px Setlist chips. Those are as drawn, and pass WCAG 2.2 AA's 24px minimum.
- Keep the 2px accent focus outline with a 2px offset on every link, button and field. It mustn't be clipped by the sidebar's edge.
- One `<h1>` a page, no skipped levels. Entry titles in lists are `<h2>`.
- No sideways scrolling at 320px.
- Everything works without JavaScript, apart from the theme and collapse buttons.

## Out of scope

The insides of Gig History, EXIF Viewer and Site Stats; app pages on phones, beyond the renamed sections; site search; the feed; any wording not listed here.

## Questions for Adrian

Ask each one when its PR comes up. The first two are small gaps the mockups didn't show him.

1. **Byline (PR 5).** Today articles say "By Adrian Parker", linked to About. The approved design has no byline, but a smoke test requires one (#254). Recommended: follow the design. The author stays in the page's metadata and structured data.
2. **Gigs with a single photo (PR 7).** Live Earth, Bert Jansch and the BBC Proms each have one. As a hero with a gallery below, the same photo would show twice. Recommended: show the hero and leave out the gallery when the set's only photo is the hero.
3. **`navtitle` (PR 4).** Nothing uses it once the sidebar lists go. Recommended: leave it in the posts and tidy it up separately.
4. **Which hero photo for each gig (PR 7).** See the plan.
