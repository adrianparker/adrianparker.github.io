# Site redesign: decisions and variations

A running record of where the build differs from the handoff, for the design review after the last pull request.

`README.md` and `IMPLEMENTATION-PLAN.md` stay as they were handed over. Where this file and either of them disagree, **this file wins**. Each pull request adds its own variations here.

## Adrian's decisions, 29 December 2026

| # | Question | Decision | Compared with the spec |
|---|---|---|---|
| 1 | In light theme, the graph paper runs through the sidebar text. Clear it? | **Keep as drawn.** | No change. "No grid behind text" applies to the content column only. |
| 2 | The flat background removes the shade difference that Gig History's panels, row stripes and pop-ups rely on. | **Use the surface colour** (`--color-surface`) for those panels, and for the setlist pop-up on gig pages. | Variation. The spec says apps don't change; these shades shift slightly. |
| 3 | Gig History and the EXIF Viewer use the faint `--color-muted` for small text. | **Give both apps the readable grey** (`--color-subtle`). | Variation. Colour only, no change to layout or size. |
| 4 | Keep the visible "By Adrian Parker" byline? | **Remove it.** The author stays in the metadata and structured data, and a smoke test checks for it there. | As recommended (README, question 1). |
| 5 | Three gigs have a single photo: Live Earth, Bert Jansch and BBC Proms. | **Show the hero and leave out the gallery** when the hero is the set's only photo. | As recommended (README, question 2). |
| 6 | Nothing reads `navtitle` once the sidebar lists go. | **Remove it in PR 4**, in its own commit. | Variation. The spec recommended leaving it for later (README, question 3). |

**Visual baselines** are refreshed once, after the last pull request, not after each one. Until then the visual suite is expected to fail.

Which hero photo each gig gets (README, question 4) was settled in PR 7: Adrian chose one for each of the 24 gigs with a photo set.

## Gaps in the handoff, and how the build fills them

Found by checking the spec against the code. Adrian has seen those marked †; the rest are implementation choices to look at in the review.

| PR | Gap | Approach |
|---|---|---|
| 1 | The spec leaves shortcodes out of the word count, but `{% image %}` descriptions show as captions. | Follow the spec: captions aren't counted. Counting them changes no entry's minutes today. |
| 1 | `wordCount()` also counts code and spell-checker comments, not only footnotes. | A separate reading-time function. `wordCount()` is unchanged, so search engines see the same figure. |
| 1 | The approved date line has no "Reading time:" label. | The label stays until PRs 5 and 6 rebuild those lines. |
| 2 | † The Subscribe button's text is 3.6:1 in the dark theme, below AA. | Use the design's accent button, with a hover that stays readable. |
| 2 | Gig History uses a system font stack, not Arial. | Leave it as it is. The check is that app fonts and sizes don't change. |
| 3 | † With the sidebar collapsed, non-article pages would have no way to subscribe between PRs 3 and 4. | Show the footer link there until PR 4 adds the envelope icon. |
| 5 | † "More gigs" doesn't say whether to pick the nearest three before or after removing repeats. | After. The Datsuns example only works that way. |
| 5, 6 | The short and full dates need formats the site doesn't have. | Add them for the drawn places. Other pages keep today's format. |
| 6 | Home sets its own `htmlTitle`, which would repeat on `/page/2/`. | Work out a separate title for later pages. |
| 7 | The slideshow's first photo always loads eagerly, and a test requires it. | Load it lazily only when the page has a hero, and test both cases. |

## Changes from today's site that the design implies

These follow the approved design, but the spec doesn't mention them:

- Gig History, EXIF Viewer and Site Stats lose their direct sidebar links. They're one click further away, under Apps.
- The "Elsewhere" heading and the external-link icons go from the sidebar.
- On phones, "Home" becomes "All writing".

## Corrections to the handoff

- PR 4: `tests/exif-viewer.test.mjs` doesn't use the old portrait, so it needs no change.
- PR 4: `tests/theme.test.mjs` tests the old letter rail, so it does.
- PR 6: `sitePages()` is in `scripts/site-stats-live.mjs`, not `lib/`. `sectionOf()` already counts `/posts/page/2/` as Posts.
- PR 6: the smoke test that looks for "The Datsuns @ Underworld" in list titles also needs changing.

## Results by pull request

**PR 1, reading time.** 21 of the 39 entries changed, against "about 20" in the spec, and all five expected values matched.

**PR 2, type and colour.** Every font and text size inside the three apps is unchanged, checked element by element at 1280px and 390px. Variations:

- **The plain background behind the text column waits for PR 4**, which sets the column's width. Until then the light theme's lines still run behind text, as they did before, but fainter and without the small squares.
- **`--color-muted` is gone** rather than left in place. The EXIF Viewer only read it through another variable, which now points at `--color-subtle`, so nothing used it.
- **The sidebar has the new font but its old sizes**, because PR 4 rebuilds it. The current page is marked in a readable grey in the dark theme until then.
- **The privacy text is 14px on app pages too**, because the footer is shared.
- The headline contrast figures in the spec are now tests, on real pages and in both themes.

**PR 3, email updates.** A smoke test now checks that every page has either the form or the link. Variations:

- **App pages show the footer links on phones.** They were hidden there, which would have left no way to subscribe.
- **With the sidebar collapsed on a desktop**, pages without the form show "Email updates" alone at the foot of the page. PR 4 replaces that with the envelope icon.
- **"RSS Feed" is now "RSS"** in the sidebar as well as the footer, as drawn. They share one list.
- **The footer's "Elsewhere" heading is gone**, as drawn. It stays as a label for screen readers.

**PR 4, sidebar, portrait and column width.** Portrait, site name, buttons and text column match the drawn sizes exactly, and no page scrolls sideways at 320px, 768px or 1280px. Variations and choices:

- **The app heading's capitals line up with an article's**, as before, so an app's title sits about 8px lower than the portrait's top edge. The apps' own heading size is unchanged.
- **The light theme's plain background stops at the edge of an app's column**, as drawn, and reaches 24px past the text on content pages.
- **Tables use 16px text on phones**, so the widest ones fit a 320px screen.
- **The phone bar on app pages** still marks each section with a letter. "All writing" gets a W, because Apps has the A.
- **The default sharing image is still a small card.** The new portrait is 550px, too small for a large one. About keeps that image, not its own phone portrait.
- **Pure's grid stylesheet is gone**, along with the external-link and RSS icons, because nothing uses them. One post had an external-link icon in its text, so that link is now plain.
- **The sidebar no longer animates** when it collapses. The design doesn't call for it.

**PR 5, articles.** All three "What to read next" examples come out exactly as the spec lists them. No page scrolls sideways at 320px, 768px or 1280px. Variations and choices:

- **"Originally published on my old blog" sits 8px under the summary**, closer than the usual 28px, so the two read together.
- **Quoted emails stay at the normal text size.** The drawn quote style is 15% larger, which suits the single line in When Grandfather Met the Queen but not the whole emails in the World Cup scam post. Quotes of more than one paragraph keep the bar and colour only.
- **Each act stays on one line with its Setlist button.** Live Earth has 18 support acts, and names were splitting from their buttons.
- **The gig's title is gone from the slideshow's badge**, as drawn. Screen readers still get it.
- **Tall photos are limited to 640px high** by the size written into the page, not by the stylesheet, so they keep their shape and the text doesn't jump as they load.
- **The subscribe form after an article is in a bordered panel**, as drawn. PR 3 left the panel out.
- **About and Email updates use the same text spacing as articles**, so all the pages match.
- **Artist and venue pages keep their full dates and wording.** Dates in their tables no longer break across two lines.

**PR 6, lists.** Home, Posts, Gigs and Apps match the drawings. Today there are two pages of everything (39), one of posts (13) and two of gigs (26). Variations and choices:

- **Home keeps its search title and description.** Only the later pages are titled "Posts and gigs, page 2", with a description of their own.
- **The heading on later pages is the same as on the first**, such as "Gigs", as drawn. The page number is in the browser tab and at the foot of the list.
- **Site Stats needed one change, not two.** Addresses such as `/gigs/page/2/` are turned into the list's own address before anything is counted, so `sitePages()` stays as it was.
- **The `<!-- excerpt -->` markers now do nothing.** They stay in the existing posts, but new posts and gigs no longer get one, and the code that read them is gone.
- **The reading time on Cognitive Reframing is 9 minutes**, not the 10 drawn. The build works it out from the text.

**PR 7, gig hero photos.** All 24 gigs with a photo set have a hero, chosen by Adrian. None of the crops cuts off a head. Variations and choices:

- **The Datsuns (2026) uses `IMG_0791`**, not the `IMG_0805` in the drawing. Adrian preferred it. Mudhoney uses the photo that was drawn.
- **Bert Jansch's hero is Beth Orton**, who supported him. It is the only photo from that night, and the review mentions it.
- **Live Earth, Bert Jansch and the BBC Proms have no gallery**, because the hero is their only photo.
- **The Night Before has no hero.** Its photos are placed in the review itself, so it has no photo set to choose from.
- **Every photo in the gallery loads lazily when there is a hero.** Without one, the first still loads straight away.
- **A hero without a caption** would show no caption. Every hero has one today.
