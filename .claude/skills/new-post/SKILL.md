---
name: new-post
description: Scaffold a new blog post for adrianparker.com with correct front matter, filename, and excerpt marker. Use when Adrian asks to start, draft, or create a new blog post (not a gig — use new-gig for concerts).
---

# New blog post

Create a post in `content/posts/`. For a concert review, use the `new-gig` skill instead.

## 1. Gather

Ask only for what you don't already have, one question at a time:

- **What question does this post answer?** For how-to, travel and dive posts this shapes the opening and the headings (step 3). For a personal story, "none" is a fine answer.
- **Title** — as displayed at the top of the article.
- **Navtitle** — short form for the sidebar. Offer a shortened title as the default; many posts just reuse the title.
- **Summary** — one line, shown on the index page and under the title.
- **Metadesc** — a search-engine description. Unique, 120-155 characters, and distinct from the summary: written for someone deciding whether to click from a results page.
- **Tags** — always `post`. Ask whether to add a topic tag such as `diving`, and whether to set `featured: true` (lists it in the sidebar; up to four show, newest first).

## 2. Filename

`content/posts/Kebab-Case-Title.md` — capitalised words joined by hyphens, matching the title. Examples in the repo: `Can-I-Touch-Your-Feet.md`, `Cognitive-Reframing.md`, `Tangalooma-Wrecks.md`.

Strip apostrophes and punctuation. `Can I Touch Your Feet?` → `Can-I-Touch-Your-Feet.md`.

This becomes the URL and should never change, so keep dates and "new" out of it, and confirm it with Adrian before writing if the mapping isn't obvious.

If a published post ever has to be renamed, leave a stub at the old filename so old links still work:

```yaml
---
layout: redirect-layout.njk
eleventyExcludeFromCollections: true
title: 'Redirecting…'
redirectTo: /posts/New-Slug/
---
```

## 3. Write the file

Keep this key order exactly:

```yaml
---
layout: post-layout.njk
title: 'Full Title As Displayed'
navtitle: 'Short Title For Sidebar'
summary: 'One line shown on the index and at the top of the article'
metadesc: 'A brief description for search engines'
date: YYYY-MM-DD
readingtime: 'N minutes'
tags: ['post']
---

## Opening heading

First paragraph.

<!-- excerpt -->

Rest of the post.
```

- `date` — today, unless Adrian says otherwise.
- `readingtime` — word count ÷ 200, rounded up. `'1 minute'` singular, `'N minutes'` plural. Recalculate this if you substantially edit the post later.
- Body starts with `##`, not `#` — the layout already renders the title as the `<h1>`.
- The `<!-- excerpt -->` marker sets what appears on index pages. Put it after the first paragraph or two — enough to draw someone in, not the whole opening section.

**How-to, travel and dive posts** also get a quick answer straight after the opening, and 2-4 common questions as headings near the end. `Wine-Cork-Notice-Board-How-To.md` is the model. Don't force either onto a personal story.

**Links and images:**

- Link to at least two related pages on this site, and suggest one older post that could link back, with the exact sentence to change. Edit the older post only if Adrian agrees.
- Link places, venues and organisations once to an authoritative page. Check each URL loads.
- Give photos descriptive file names before publishing (`beqa-lagoon-bull-shark-01.jpeg`, not `IMG_1234.jpeg`), and ask Adrian what each one shows so its alt text is accurate and unique.

Proofread the front matter yourself, because the spell checker skips it, then run `npm run spellcheck`.

## 4. Verify

```bash
npm run build
npm test
```

`npm test` checks the search basics on every page: one H1, unique title and description, unique alt text, valid structured data, and a place in the sitemap. A new post also changes the home page, the posts index and the sidebar, so visual differences there are expected: report them, and refresh baselines only if Adrian says so (`update-baselines` skill).

Confirm `_site/posts/<Slug>/index.html` exists and the post appears on `_site/index.html`. Then check it renders:

```bash
npm run serve
```

## Notes

- Images use `{% image "Post-File-Stem/photo-name", "Alt text" %}`, after publishing the set with `npm run photos -- <Post-File-Stem> <folder> --upload` (README → Photos). Never add photos to the repo. The alt text is **also rendered as the visible figcaption**, so write it to work as a caption.
- Video lives in the same media bucket and uses its full address: `{% video "https://d200vq1iaq5hh.cloudfront.net/clip.mp4" %}`.
- Don't commit to `master` — branch and open a PR, per CLAUDE.md.
