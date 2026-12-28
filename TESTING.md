# Testing Guide

How to run, maintain and troubleshoot the tests for adrianparker.github.io.

## The three suites

| Suite | What it covers | Speed | Runs in CI |
|---|---|---|---|
| **Unit** (`tests/unit/*.test.mjs`) | Everything in `lib/` — collections, filters, shortcodes | ~60ms | yes |
| **Smoke** (`tests/smoke.test.mjs`) | The build produced the right pages, with the right structure | ~60ms | yes |
| **Theme** (`tests/theme.test.mjs`) | Light/dark toggle behaviour, persistence, no-JS fallback | ~35s | no, local only |
| **Analytics** (`tests/analytics.test.mjs`) | PostHog config, custom events, no third-party requests | ~18s | no, local only |
| **Gig History** (`tests/gig-history.test.mjs`) | Filter "active" indicator matches real focus, in both themes | ~20s | no, local only |
| **Visual regression** (`tests/visual-regression.test.mjs`) | Rendered appearance, against local baseline screenshots | ~55s | no, local only |

Mocha for running, Chai for assertions, c8 for coverage, cheerio for DOM
assertions, Playwright + pixelmatch for screenshots.

## Commands

```bash
npm run test:unit      # unit tests + coverage gate. No build, no browser
npm run test:smoke     # build + smoke tests
npm run test:theme     # build + light/dark theme behaviour
npm run test:analytics # build + PostHog config and custom events
npm run test:gighistory # build + gig history filter active indicator
npm run test:visual    # build + visual regression
npm test               # everything
npm run test:headless  # build + smoke only — what the deploy workflow runs
```

Each browser suite serves on its own port so they can share one mocha
process under `npm test`: visual regression on 3000, theme on 3001,
analytics on 3002.

**Testing analytics:** the remote PostHog script is blocked throughout that
suite. That is deliberate — once the real script loads it replaces
`window.posthog` wholesale and captures become unobservable. Blocked, the
snippet's queueing stub stays in place and every call is appended to
`window.posthog` as an array entry, which the tests read directly.

Run `npm run test:unit` constantly — it is effectively instant. Run the
visual suite before anything touching CSS or templates.

First-time setup for the visual suite:

```bash
npx playwright install chromium
```

## Coverage

Coverage applies to `lib/` only, and the floor in `.c8rc.json` is **100%** on
statements, branches, functions and lines.

That is a description of where the code actually is, not an aspiration.
`lib/` is three modules of pure functions with tests written alongside them.
A lower floor would permit a regression from the current state.

**No PR may lower it.** If something in `lib/` becomes genuinely unreachable,
mark it:

```js
/* c8 ignore next 3 -- unreachable: Eleventy guarantees a Date here */
```

Templates and CSS are not unit-testable. Smoke and visual regression cover
those.

## Visual regression

### How it works

Pages are listed once in `tests/config.mjs` under `testPages`, and the suite
crosses them with every viewport in `viewports`. Adding a page means adding
one line; you do not touch the test file.

Baselines live in `tests/screenshots/`. They are gitignored to save disk
space, so they exist only on the machine that made them, there is no undo, and
they never appear in a PR. Actual captures go to `tests/screenshots-actual/`,
also gitignored, along with `diff-*.png` images for anything that differed.

A fresh clone or worktree has no baselines, and switching branches does not
switch them. The `update-baselines` skill covers both.

### Themes

Every page is captured in **dark**. Only the pages in `lightThemePages`
(currently the home page and a gig post) are also captured in **light**.

That is deliberate rather than lazy. Layout regressions look identical in
either theme, so a second full set would mostly duplicate the first; colour
bugs that survive a theme switch — a hardcoded value, an icon that cannot be
recoloured — are asserted directly in `tests/theme.test.mjs`.

The two chosen pages between them cover entry listings, the gig metadata card
and its hairlines, external links, images and the footer.

Baseline filenames carry the theme: `home-page-desktop-dark.png`.

### Thresholds

`maxDiffRatio` in `tests/config.mjs` is **0.1%** of pixels, uniformly.

Previously most pages allowed 5% while two video-post assertions demanded
exactly 0. 5% is loose enough that an entire sidebar column could change
without failing.

### Determinism

Four things make the capture repeatable, all in
`tests/utils/screenshot-utils.mjs`. Each was added in response to a specific
observed flake, not speculatively:

1. **Lazy images are forced eager, then awaited via `decode()`.** The image
   shortcode emits `loading="lazy"`, and these are `fullPage` captures, so
   whether a below-the-fold image had decoded when the capture fired was pure
   timing. This produced a bimodal 336,420-pixel difference on the video post
   in roughly half of all runs. `complete` did not catch it — a deferred lazy
   image has not requested its fetch yet, and `complete` only means bytes
   arrived, not that the frame is paintable.
2. **Every image must report `complete`.** Without this a gig post compared
   clean alone but differed by ~5,000 pixels inside a full run, because a
   remote image (at the time, its Flickr thumbnail) had not arrived. Photos
   now come from the media bucket, which is still a remote host.
3. **Third-party scripts are blocked.** Dropped is remote JavaScript that
   rewrites the DOM after load. The case that prompted it was the Flickr
   embed script gig posts used to carry, which enhanced gig markup
   client-side and had not reliably finished by capture time; the rule
   stays because the analytics script is remote too.
4. **Third-party media is blocked.** The video post embeds a remote MP4 with
   `preload="metadata"`, whose load state is not deterministic. Costs nothing
   in layout terms: `.video-wrapper` has a fixed 16/9 aspect-ratio box, so the
   element occupies identical space either way.

Stylesheets, fonts and images still load, so captures stay faithful to what a
reader sees.

If you are chasing a flaky page, **locate the diff band before theorising**.
Reading the y-range out of the diff PNG identified the lazy-image bug in one
step, after two plausible-but-wrong hypotheses (the remote video, then a
third-party widget image) had already been chased and eliminated. A 600px-tall
band matching a generated 800x600 photo is a much stronger signal than any
amount of reasoning about what *might* be racing.

## Updating baselines

Follow the `update-baselines` skill. It covers deciding whether a refresh is
right, building baselines from nothing, backing up the old ones and replacing
only those that changed.

**A failing visual test is not automatically a stale baseline.** If you
changed a dependency, refactored or touched config, it is a **regression**:
investigate, do not regenerate.

There is nothing to commit afterwards. List the refreshed baselines, and why
they changed, in the PR description.

### A Playwright bump invalidates every baseline

Playwright pins a Chromium build. A new Playwright means a new Chromium,
which rasterises text slightly differently — measured at 0.02–0.25% per page
on the 1.59 → 1.62 bump, scaling with how much text a page carries. Index
pages shifted most; sparse pages least. Enough to cross the 0.1% threshold on
six of the twelve baselines.

So a Playwright upgrade always needs a full local baseline refresh after
merging.

**This will not be caught by CI**, because visual regression only runs
locally (#44). A Dependabot Playwright bump goes green through the PR check
and then breaks every local visual run. Before merging one, run the visual
suite on its branch and check the differences are only text rendering.

Also note `npx playwright install` **prunes browser builds the installed
version does not use**. Installing browsers for a newer Playwright and then
reverting the package leaves you with no usable browser and a confusing
"Executable doesn't exist" error. Re-run `npx playwright install chromium`
after any Playwright version change in either direction.

### After an image-pipeline change, delete `_site` first

`@11ty/eleventy-img` skips regenerating images that already exist in the
output directory. After changing anything in the image pipeline, a plain
rebuild leaves the old files in place and the visual suite passes
misleadingly.

This actually happened during the Eleventy 3 upgrade: two runs passed before
`rm -rf _site` revealed a deterministic 834,337-pixel difference from sharp
re-encoding.

```bash
rm -rf _site && npm run test:visual
```

## Understanding failures

**`No baseline for <page> @ <viewport>`** — the page is new, or its baseline
was deleted. Generate it (see the `update-baselines` skill). Note this
*fails*; it used to skip, which meant a deleted baseline silently passed.

**`image dimensions differ — baseline WxH, actual WxH`** — the page changed
height or width. Almost always real: added content, or a layout change.

**`N pixels differ (X%), over the 0.1000% threshold`** — appearance changed.
Check the diff image.

**Smoke failures** are structural — a missing element, a shortcode that did
not render, a link pointing somewhere unexpected. They assert on parsed DOM,
so they describe what is actually wrong rather than which substring vanished.

## Adding tests

**A new page under visual regression:** add one line to `testPages` in
`tests/config.mjs`, run the suite (it will fail with "No baseline"), then
copy the new page's screenshots into `tests/screenshots/`.

**New code in `lib/`:** it needs unit tests in `tests/unit/`, and the coverage
gate will fail the build if you skip them. That is the point.

## Troubleshooting

**Port already in use** — the visual suite serves on 3000, `npm run serve`
uses 8080. Kill whatever is holding the port.

**Playwright browser not found**

```bash
npx playwright install chromium
```

**Screenshots differ on another machine** — font rendering differs across
operating systems. Baselines are macOS-generated. Visual regression is
deliberately local-only for this reason (decided in #44): a threshold loose
enough to absorb cross-platform text rendering would be too loose to catch
real layout regressions. Rely on running `npm run test:visual` locally
before pushing anything visual.
