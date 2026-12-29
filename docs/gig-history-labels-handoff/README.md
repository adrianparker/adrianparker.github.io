# Gig History labels: readable pills

A small fix, one PR. The category pills ("Music", "Theatre") and the "Setlist ›" chips in Gig History are hard to read. Both put accent text on a `--color-rule` fill.

| Theme | Category pill | Setlist chip | Needed |
|---|---|---|---|
| Dark | 2.7:1 | 2.7:1 | 4.5:1 |
| Light | 4.0:1 | 4.3:1 | 4.5:1 |

Measured on the live site on 29 December 2026. The problem was there before the redesign.

## The change

Make both an outline instead of a fill, matching the Setlist chip on gig pages (`.gig-facts .setlist-chip` in `static/index.css`):

- transparent background
- 1px `--color-rule` border
- text stays `--color-accent`
- the Setlist chip's border turns `--color-accent` on hover, and its background stays transparent

Keep their size, shape, font and position. The border adds 1px on each side, so take 1px off the padding to keep the rows the same height.

**Where:** in `static/index.css`, scoped to `.app-page .gig-history-app`, beside the existing column heading override (`.app-page .gig-history-app thead th`), and for the same reason: `gig-history.css` belongs to the Gig Tracker agent (see `content/GigHistory/README.md`). Don't edit it, and don't change what `#2a2e38` maps to in `gigHistoryApp.mjs`.

## Checks

- Extend `tests/theme.test.mjs`: both pills reach 4.5:1 in both themes, on a plain row and on a striped one.
- `npm run test:gighistory`, `npm run test:gighistory-setlist-review` and `npm run test:theme`.
- Look at it at 1280px and 390px in both themes, including a row being hovered.
- Two or four visual baselines will change: `gighistory-app` and, if any pills are in view, `gighistory-app-stats-london`. Refresh them only when Adrian says yes.

## Not included

The blue negative portrait. Adrian tried it in the light theme and dropped it on 29 December 2026: the same portrait stays in both themes.
