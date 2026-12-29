# Site redesign: implementation plan

Seven pull requests, in this order. Each one goes live when Adrian merges it, so the site has to look finished after every one. The spec for all of it is `README.md`.

## How to work through it

1. Start each PR from an up-to-date `master`, on its own branch. Don't build on whatever branch happens to be checked out.
2. **One PR at a time.** Open it, stop, and wait for Adrian to merge before starting the next.
3. If a question in `README.md` belongs to this PR, ask it before you start.
4. Serve it locally and give Adrian the links before running visual baselines (`CLAUDE-code.md`, section 5).
5. Compare with `screens/` at 1280px and 390px, in both themes.
6. When a test describes the old design, change the test in the same PR and say so in the description. Don't delete a check without replacing what it protected.

**Commit this folder first**, as part of PR 1. It isn't in git yet.

**Before every PR:** `npm run test:unit`, `npm run build`, `npm run lint:html`, `npm run test:smoke`, `npm run test:theme`, `npm run test:analytics`, and the suites named below. Then `npm run test:visual`.

| PR | Branch | Size | What readers notice |
|---|---|---|---|
| 1 | `redesign/reading-time` | Small | Correct reading times |
| 2 | `redesign/type-and-colour` | Medium | New body font, calmer backgrounds, readable small text |
| 3 | `redesign/email-updates` | Small | Quieter subscribe wording and a page for it |
| 4 | `redesign/sidebar` | Large | New portrait, sidebar, phone header and column width |
| 5 | `redesign/articles` | Medium | New article top and "More" links |
| 6 | `redesign/lists` | Medium | Merged, numbered lists |
| 7 | `redesign/gig-hero` | Small, plus Adrian's choices | A photo at the top of gig reviews |

---

## PR 1: Reading time

README: Reading time.

1. Add a tested reading-time function to `lib/`, and a filter for it. Cover: rounding either side of a half, the minimum of 1, footnotes, shortcodes, comments, code and links.
   → check: `npm run test:unit` at 100%.
2. Use it in `index.njk`, `post-layout.njk` and `gig-layout.njk`. `head.njk` already reads `page.rawInput`; confirm the same text is available for entries in a collection.
   → check: the five values in the README's table.
3. Remove `readingtime` everywhere the README lists.
   → check: `grep -rn readingtime content lib tests scripts README.md CLAUDE.md .claude` finds nothing. The gitignored `template.hmmm` is Adrian's: mention it, don't edit it.

## PR 2: Type and colour

README: Type, Colour.

1. Tokens and the flat backgrounds, in all four theme rules. The grid is set separately for the toggle and the system setting.
2. Zilla Slab: dependency, three copied files, `@font-face`, preload.
   → check: no font request leaves the site (`npm run test:analytics` covers this).
3. Replace `--color-muted` on text and hovers, and fix the subscribe button's text colour.
4. Extend `tests/theme.test.mjs` to check 4.5:1 for body, accent, subtle and button text, in both themes.
5. The text column is still wide until PR 4. That's expected.
   → check: text inside Gig History, EXIF Viewer and Site Stats is still Arial and the same size. Also run `npm run test:gighistory` and `npm run test:site-stats`.

## PR 3: Email updates

README: Email updates, About (first point), Privacy notice.

1. Add `/email-updates/` using the existing form partial with the new wording.
2. Show the form only on posts, gigs and that page. Add the link everywhere else: under Elsewhere in today's sidebar, and in the footer. PR 4 moves the sidebar one.
3. Remove the subscribe paragraph from About.
4. Rename the privacy heading and restyle the footer links.
5. New smoke test: **every built page has either one form or the link, never both, never neither.** Skip redirect stubs. Update the test that compares the sidebar's external links with the footer's.
   → check: that test, plus the sitemap test.

## PR 4: Sidebar, portrait and column width

README: Layout, Sidebar, About, Portrait. This is the big one, and it can't usefully be split: the grid, sidebar and phone header share the same markup.

1. Add both portraits to `static/img/`, replace every reference, delete the old file.
2. Rebuild `sidebar.njk` as one set of markup that serves as the full sidebar, the icon rail and the phone header, arranged by CSS. Remove `mobile-nav.njk`, `sidebar-nav.njk` and `.sidebar-rail`. One theme button per content page.
3. The new grid, on content and app pages.
4. The phone portrait on About.
5. Update the section list in `app-nav.njk`.
6. Remove what this leaves unused: the recent and featured collections and their tests, `featured` front matter, old CSS, and old tokens nothing reads.
7. Rewrite `tests/sidebar-collapse.test.mjs` for the new widths (192px and 48px), icons and labels. Keep its checks for reload, moving between pages, and phones. Add:
   - The portrait's distance from the top of the window is the same at scroll 0, halfway and at the end, on a short and a long page.
   - In a 600px-tall window, the sidebar scrolls by itself.
   - No sideways scrolling at 320px, 768px or 1280px.
   - Collapsed, a non-article page still has a visible Email updates link.
8. Update the smoke tests that describe the old sidebar, rail, featured posts and portrait.
   → check: `npm run test:sidebar`, `npm run test:app-nav`, `npm run test:gighistory`, and the EXIF Viewer tests.

## PR 5: Articles

README: Articles, except Hero photo.

1. A tested function for a gig's display name (the part before " @ "). Lists use it in PR 6.
2. A tested function for the "More" groups. Cover the three worked examples, two acts on one bill, Live Earth, no groups, and no repeats.
3. New tops for `post-layout.njk` and `gig-layout.njk`, the facts list, the text styles and the slideshow's look.
4. Replace `entry-nav.njk`, and the smoke test for older and newer links.
5. Bring the artist, venue and 404 pages into the new style.
   → check: `npm run test:slideshow`, `npm run test:gig-post-setlist`. Look at a gig with several support acts, a post with footnotes, one with a quick answer, one with a quote and one with `originallyPublished`.

## PR 6: Lists

README: Lists.

1. Shared entry and page-number partials.
2. Pagination on `index.njk`, `posts/index.njk` and `gigs.njk`, with unique titles and descriptions.
3. The Apps list.
4. Numbered pages in Site Stats' section matching, with unit tests.
5. Replace the "Bounded home page" smoke tests with: 20 entries a page at most; every post and gig appears exactly once across the numbered pages; the range and totals are right; every numbered page is in the sitemap with its own canonical link; `/posts/` lists no gigs, and `/gigs/` no posts.
   → check: `/`, `/page/2/`, `/posts/`, `/gigs/` and `/gigs/page/2/` with JavaScript off.

Today that means two pages of everything (39), one of posts (13) and two of gigs (26). Work these out in tests from the content; don't write the numbers in.

## PR 7: Gig hero photos

README: Hero photo.

1. Look up and show the photo. Unit-test a good name, a wrong name and no name.
2. Add `--hero <name>` to `npm run new-gig`, which needs `--photos`. Update `lib/gig-stub.mjs`, its tests and the key order.
3. Update the `new-gig` skill: once the photos are published, **show them to Adrian and ask which one is the hero**. Update its front matter example and its checks, and `CLAUDE.md`'s gig section.
4. **Adrian chooses for the 24 existing gigs with photos.** Make one local page showing each gig's photos with their names, so he can reply with a list. Keep it out of the repo. Suggest one for each gig: landscape, and the act clearly in view. Any he skips stay without a hero.
5. Add his choices to the front matter.
   → check: each hero page, at both widths, for a crop that cuts off a head.

---

## After PR 7

- Run the whole suite once more, and read the site through at 390px and 1280px in both themes.
- Update `CLAUDE.md` and `README.md` where they still describe the old sidebar, subscribe form or lists.
- Tell Adrian what's left over, such as `navtitle`, rather than cleaning it up unasked.
