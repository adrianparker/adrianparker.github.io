---
name: update-baselines
description: Regenerate the visual regression baseline screenshots for adrianparker.com after a deliberate design change. Use when visual regression tests fail because of an intentional CSS or layout change, or when Adrian asks to update/refresh the baselines.
---

# Update visual baselines

Baselines live in `tests/screenshots/`. They are gitignored to save disk space, so they exist only on this machine, there is no undo, and they never appear in a PR. Actuals land in `tests/screenshots-actual/`, also gitignored.

Switching branches does not switch baselines. They describe whichever branch they were last refreshed from, so expect differences when testing a branch that lacks a change they already include.

## No baselines yet

A fresh clone or worktree has none, and every page fails with "No baseline". Build them from `master`, not your branch. Otherwise your own changes become the baseline and the tests can't catch anything. With `master` checked out:

```bash
rm -rf _site tests/screenshots-actual && npm run test:visual
mkdir -p tests/screenshots
for f in tests/screenshots-actual/*.png; do
  case "$(basename "$f")" in diff-*) continue ;; esac
  cp "$f" tests/screenshots/
done
```

Then return to your branch and run `npm run test:visual` as usual.

## Before you regenerate — stop and check

**A failing visual test is not automatically a stale baseline.** Decide which of these you're looking at:

- **Deliberate design change** (you edited CSS or layout markup) → regenerating is correct.
- **Change that should have been invisible** (dependency upgrade, template refactor, config change) → this is a **regression**. Investigate it. Do not regenerate.

Look at the diff image in `tests/screenshots-actual/diff-*.png` and confirm the change is what you intended, over the whole page — not just in the area you were working on.

**After any image-pipeline change, delete `_site` first.** `@11ty/eleventy-img` skips regenerating images that already exist, so a plain rebuild leaves stale files and the suite passes misleadingly. This bit during the Eleventy 3 upgrade: two runs passed before `rm -rf _site` revealed a deterministic 834,337-pixel difference.

## Regenerate

```bash
rm -rf _site tests/screenshots-actual && npm run test:visual
```

Back up the current baselines, then replace only the ones that failed, by name:

```bash
rm -rf tests/screenshots-previous
cp -R tests/screenshots tests/screenshots-previous
for n in exif-app-desktop-dark exif-app-mobile-dark; do
  cp "tests/screenshots-actual/$n.png" tests/screenshots/
done
```

To undo, copy the files back from `tests/screenshots-previous/`. Only the latest backup is kept, so don't run the backup step twice for one refresh.

Do **not** copy everything with `cp tests/screenshots-actual/*.png tests/screenshots/`. It sweeps the `diff-*.png` files into the baselines, and replaces passing baselines with tiny rendering differences.

## Confirm

```bash
npm run test:visual
```

Everything should pass. There is nothing to commit: list the baselines you refreshed, and why, in the PR description, since the PR itself cannot show them.

If a page fails intermittently rather than consistently, do not reach for the
threshold. The suite is deterministic by design — it waits for every image to
report `complete` and blocks third-party scripts. Intermittent failure means
something remote is affecting that page; find it.

## Adding a page

Add one line to `testPages` in `tests/config.mjs`. The suite crosses it with
every viewport automatically. The first run fails with "No baseline" — that is
correct, then copy the new page's screenshots into `tests/screenshots/`.
