# adrianparker.github.io

## Summary
This project is the personal blog of Adrian Parker, [AdrianParker.com](https://www.adrianparker.com/).

## Tech

Website is static content, generated using [Eleventy](https://www.11ty.dev/) and hosted on [GitHub Pages](https://pages.github.com/).

**Styling**: Custom CSS (`static/index.css`) built on [Pure.css](https://purecss.io/) framework with a dark theme and responsive design.

**Deployment**: Automated via [GitHub Actions](https://github.com/features/actions) workflow — changes pushed to `master` branch trigger build validation (smoke tests) and automatic deployment to GitHub Pages. After each deploy, the pages that changed are submitted to [IndexNow](https://www.indexnow.org/) (`scripts/indexnow.mjs`); a failed ping never fails the deploy.

Highly recommended looking into Eleventy and GitHub Pages if you are wanting a website of your own.

## How To

### Install

Git clone into a directory, change into that directory, then:
```
npm install
npm run build
```

### Serve site locally

Open Terminal at root of folder, then run this command.
```
npm run serve
```
You should see output showing you the site is now being served, most likely at localhost:8080. Ctrl-C to terminate the server. It will live reload on file changes.

`npm start` does the same thing.

#### Trusted https on localhost (optional, one-time)

By default the dev server is plain http. To serve it over https without a
browser warning (Safari warns on a plain http localhost too), generate a
locally-trusted certificate with [mkcert](https://github.com/FiloSottile/mkcert):

```
brew install mkcert
mkcert -install       # once per machine — adds mkcert's CA to your trust store
npm run certs          # generates .certs/localhost.pem + .certs/localhost-key.pem
```

`npm run serve` then automatically serves over https once those files exist.
The certificate is valid for about 27 months (Apple caps locally-trusted
certs at 825 days) — re-run `npm run certs` when it expires.

### Run tests

Automated tests validate the build and design:
```
npm test
```

This runs smoke tests (build validation) and visual regression tests (screenshot comparisons). See [TESTING.md](./TESTING.md) for detailed testing documentation, including how to run tests individually and update baselines.

### Spell checking

Posts and gigs are spell checked with [cspell](https://cspell.org/) (`en-GB`). Run it over every post:
```
npm run spellcheck
```

A `pre-push` git hook (`.githooks/pre-push`, installed via the `prepare` npm script) also spell checks any post or gig markdown files changed by the commits being pushed, and blocks the push on any misspelling.

Only rendered content is checked — front matter, Nunjucks tags/shortcodes, HTML tags/comments, and URLs are stripped first. Accepted words that aren't real misspellings can be allow-listed two ways:
- **Project-wide**: add the word to the `words` list in `cspell.json`.
- **Per-file**: add a `<!-- cspell:words WordOne WordTwo -->` comment anywhere in that file's markdown.

### Site Stats

`/Site-Stats/` shows the site's own PostHog analytics for the last 180 days. It is built from PostHog data at build time by `content/_data/siteStats.mjs`, with every number coming from a HogQL query (`lib/site-stats-fetch.mjs`) or arithmetic on one (`lib/site-stats.mjs`).

Where the data comes from:
- **`POSTHOG_PERSONAL_API_KEY` set**: live from PostHog. Put a personal API key scoped to *Query: read* on the AdrianParker.com project in a gitignored `.env` file as `POSTHOG_PERSONAL_API_KEY=…`. `npm run build` and `npm run serve` load it automatically. Results are cached in `.cache/` for an hour. A failed fetch fails the build.
- **No key** (CI, a fresh clone): the committed snapshot in `content/SiteStats/snapshot.json`. Refresh it from live data, then commit it:
  ```
  npm run stats:snapshot
  ```
- **Tests**: `test:visual`, `test:theme` and `test:site-stats` build from the frozen fixture `tests/fixtures/site-stats-sample.json`, so live data never moves a baseline.

Only `www.adrianparker.com` traffic is counted, and never anything from a browser that has ever been tagged `internal_user`, including its visits from before it was tagged (see `?internal=1` in `partials/analytics.njk`).

## Creating Posts

Blog posts are written in markdown and placed in `content/posts/`. Each file:
- Uses kebab-case naming: `My-Post-Title.md`
- Includes YAML front matter with `title` and `metadesc`
- Is automatically converted to HTML and deployed

Example:
```markdown
---
layout: post-layout.njk
title: My Blog Post
summary: Displayed on homepage entry and at top or article
metadesc: A brief description for search engines
date: YYYY-MM-DD
tags: ['post']
---

# My Blog Post

Post content in markdown...
```

### Creating a gig post

Gig reviews live in `content/posts/gigs/`. When the gig already has a row in
`content/GigHistory/gig-history.md`, scaffold the post from that row rather
than typing the front matter by hand:

```bash
npm run new-gig -- <artist>                                   # list matching rows
npm run new-gig -- <artist> <YYYY-MM-DD> --summary '...'      # write the stub
npm run new-gig -- <artist> <YYYY-MM-DD> --summary '...' --photos --hero <name>
```

The stub is written to `content/posts/gigs/<stem>.md`, where the stem is
`YYYYMMDD-Artist-Venue-City` (printed after writing). Venue, city, country,
support artists, and setlist.fm ids all come from the row. `--photos` sets
`photos: '<stem>'`, so publish the set under that stem first (see
[Photos](#photos) below). `--hero` names the photo from that set to show at
the top of the page. The script refuses to overwrite an existing file,
or to write a second post for a date that already has one.

## Photos

Photos in posts are served from an S3 bucket behind CloudFront
(`mediaUrl` in `content/_data/site.json`), not from this repo. The build
never talks to AWS: everything it needs to know about a set of photos is in a
small manifest committed alongside the content.

### How it works

- Photos are grouped into **sets**. A set id is the file stem of the post or
  gig it belongs to, e.g. `Wine-Cork-Notice-Board-How-To` or
  `20260523-Teen-Jesus-and-the-Jean-Teasers`.
- `npm run photos` resizes a folder of source photos into the site's variants —
  400px and 800px wide, as webp and jpeg, EXIF stripped (GPS included) and
  orientation baked in — and uploads them to
  `photos/<set-id>/<name>-<width>.<format>` in the bucket. The originals are
  not uploaded.
- The same run writes the set's manifest, `content/_data/photoSets/<set-id>.json`:

  ```json
  {
    "photos": [
      { "name": "IMG_1401", "width": 800, "height": 600 },
      { "name": "IMG_1403", "width": 800, "height": 1066, "caption": "Optional, added by hand" }
    ]
  }
  ```

  `name` is the source filename without its extension; `width`/`height` are
  the largest variant's, so the page can reserve the right space before the
  image arrives. Array order is display order.

  Name source files descriptively before publishing, e.g.
  `shihad-meow-nui-wellington-2025-03-16-01.jpeg` rather than `IMG_9410.jpeg`:
  the name becomes part of every image URL. Existing sets keep their names
  (#258). Give each photo a `caption` naming who, where and when; a caption
  shared by several photos in a set is numbered in their alt text
  automatically, so the alt text stays unique on the page.
- The `image` shortcode looks the photo up in its manifest and emits the
  responsive `<picture>` (one `<source>` per format, jpeg `<img>` fallback,
  lazy-loaded, captioned). An unknown set or photo name fails the build.

Everything in `lib/photo-sets.mjs` and `lib/photo-publish.mjs` is unit-tested;
`scripts/publish-photos.mjs` is the thin command-line wrapper.

### Publishing a set

One-time setup: install the AWS CLI and add a profile named `blog-photos` to
`~/.aws/credentials` for an IAM user that can only `s3:PutObject` under the
bucket's `photos/` prefix (plus `s3:ListBucket`, which `sync` needs). Nothing
in this repo or in CI ever holds AWS credentials — the script shells out to
the AWS CLI, which reads the profile itself.

Put the photos for one post in a folder, then:

```
npm run photos -- <set-id> <folder> --upload
```

Without `--upload` it does everything except the upload and prints the
`aws s3 sync` command it would have run. Variants are written to
`.photos/<set-id>/` (gitignored). A source narrower than 800px (old phone
photos can be) is published at its native size under the 800 name, and the
manifest records its real dimensions; narrower than 400px is refused.
Commit the manifest with the post that uses it.

The upload sets `Cache-Control: public, max-age=31536000, immutable`, so a
changed photo must get a new name rather than be re-uploaded under the old one.

### Embedding a photo

```njk
{% image "Wine-Cork-Notice-Board-How-To/IMG_7118", "Alt text, also shown as the caption" %}
```

The first argument is `<set-id>/<name>`. The alt text is rendered as the
visible `<figcaption>` too, so write it to read as a caption.

### Embedding a whole set as a slideshow

Gigs do this through front matter — name the set and the gig layout renders
the slideshow after the review:

```yaml
photos: '20260523-Teen-Jesus-and-the-Jean-Teasers'
hero: 'Teen-Jesus-05'
```

`hero` is optional: one photo from the set, shown at the top of the page,
cropped to 3:2. It stays in the slideshow too, unless it is the only photo.

A post can place one inline instead:

```njk
{% slideshow "20260523-Teen-Jesus-and-the-Jean-Teasers", "Teen Jesus & the Jean Teasers @ San Fran" %}
```

The second argument names the set for screen readers and is the basis of
each photo's alt text when it has no caption of its own.

The slideshow is a native CSS scroll-snap strip:
it swipes on a phone and scrolls on a trackpad with no JavaScript at all, and
the badge in the corner says how many photos there are. A small same-origin
script (`static/slideshow.js`) then adds previous/next buttons that wrap
round at either end, arrow-key stepping when the strip is focused, and
turns the badge into a "3 / 24" counter. Only the first photo loads up front, or none
if the page has a hero; the rest load as they come
into view. Nothing is fetched from anywhere but the media host — no
third-party script, no tracking.

A photo with a `caption` in the manifest shows it over the foot of its
slide.

### Adding to a set, or adding a caption

Re-run `npm run photos` on the folder with the new photos in it — existing
entries keep any fields you have added by hand (such as `caption`), new photos
are appended, and only the new variants actually transfer. To reorder, edit
the array. To caption a photo, add a `caption` to its entry and commit.
