# Review a release without replacing the existing workflow

## Copy this block into a project guide

```md
Select a skill with `npx skills add ichbinhyeok/asodock-skills` (Node.js 22.12+).
Ask “Using the saved US results, compare org.isoron.uhabits and com.oristats.habitbull for habit tracker and goal tracker. What should I recheck after my update? Do not send my drafts.”
Expected Google Play web result on December 29, 2026 UTC
- habit tracker · #1 and #5 of 23
- goal tracker · #3 and #7 of 19
Replace both packages with your own app and competitor. Unseen IDs have no measured position.
After release, approve a fresh search for each public phrase and compare the same source, market and language. Open https://asodock.com/tools/keyword-recheck to select daily checks and confirm separately.
```

## Choose one entry point

| Task | Skill and reproducible step | Browser | Check in this checkout |
| --- | --- | --- | --- |
| App Store keyword coverage | aso-keyword-coverage · `--app 1499198946 --list tracked.txt` | [Finder](https://asodock.com/tools/app-keyword-finder) | coverage.test.mjs |
| App Store keyword rank tracking | asodock-rank-evidence · approve one `compare`, save it, repeat later and use `diff` | [Confirm a watch](https://asodock.com/tools/keyword-recheck) | skills.test.mjs and CLI cli.test.mjs |
| Google Play keyword rankings | asodock-rank-evidence · `format examples/private-calendar.json` from that skill folder, or authorize one `compare` | [Checker](https://asodock.com/tools/google-play-keyword-rank-checker) | skills.test.mjs |
| Fastlane metadata review | asodock-release-check · [review two real commits and a controlled edit](fastlane-review.md) | [Diff](https://asodock.com/tools/app-store-metadata-diff) | coverage.test.mjs and project.test.mjs |
| App Store competitor keywords | aso-keyword-coverage · `--app 1499198946 --rival 1438388363` | [Overlap](https://asodock.com/tools/keyword-overlap) | package.test.mjs |
| App Store keyword localization | compare-app-store-keyword-localization · `sample JP 1499198946` | [Japan and Brazil](https://asodock.com/reports/app-store-keyword-localization) | package.test.mjs and CLI localize.test.mjs |

Run `node --test` in this checkout. [CLI tests](https://github.com/ichbinhyeok/asodock-cli) cover two observation files and source changes. Tests use fixtures. Enrollment requires user confirmation on the web.

## Try two Google Play categories

Run these in a checkout or replace the node executable and script path with `npx --yes github:ichbinhyeok/asodock-skills#v1.6.1`. Substitute a public package. The dates and depths are preserved per row.

```sh
node skills/aso-keyword-coverage/scripts/coverage.mjs --app com.droid4you.application.wallet --rival com.cleevio.spendee
node skills/aso-keyword-coverage/scripts/coverage.mjs --app com.anydo
```

On December 29, Wallet appeared at #3 of 23 for “budget app”, #5 of 30 for “expense tracker” and #8 of 30 for “savings tracker”. Any.do appeared at #18 of 30 for “daily planner”, #10 of 29 for “planner app” and #8 of 30 for “to do list”. Compare each position only with the same query and source on another date.

## Keep your own metadata files

Copy [project-review.mjs](../examples/project-review.mjs) into a local tools folder or use its absolute path. Supply two existing versions of the metadata only. The script checks a single phrase locally and prints matching fields, whole-word losses and a recheck list. Keep the output private. It makes no requests or changes. The examples assume your shell is in a directory containing both versions.

**Expo or React Native with EAS**. Supply two static JSON files containing `apple.info["en-US"].title`, `subtitle` and a `keywords` array. No JavaScript configuration runs.

```sh
node project-review.mjs expo en-US before/store.config.json after/store.config.json "daily planner"
```

**Fastlane, bare React Native or Flutter**. Pick the actual iOS or Android metadata root in each copy. The iOS folder must have name.txt, subtitle.txt and keywords.txt under the locale. Android uses title.txt, short_description.txt and full_description.txt. Play has no Apple keyword field.

```sh
node project-review.mjs ios en-US before/ios/fastlane/metadata after/ios/fastlane/metadata "spending tracker"
node project-review.mjs android en-US before/android/fastlane/metadata/android after/android/fastlane/metadata/android "habit tracker"
```

If fields are missing, supply verified values in the [local draft comparison](https://asodock.com/tools/app-store-metadata-diff) or review the visible listing separately. Never infer a hidden keyword field from public copy. For committed iOS files with default fallbacks, use the [Fastlane check](fastlane-review.md). For a read-only PR summary use [the one-file workflow](https://github.com/ichbinhyeok/asodock-fastlane-rank-check/tree/v1.4.0) with `contents: read`. Leave `allow_public`, `token` and recheck links unset to keep the check offline. Anyone with workflow access can see the summary.
