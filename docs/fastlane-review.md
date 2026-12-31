# Would a subtitle edit remove a ranked word?

If a word survives in the title or keyword field, removing it from the subtitle alone need not remove word coverage. Here is a test with a merged open-source app change and a separate demonstration on a fork. Dime has not endorsed this check.

## One phrase, two edits

The [saved, direct iTunes search](https://github.com/ichbinhyeok/dimeApp/pull/1#issuecomment-8173256855) recorded Dime at #73 of 192 returned US results for “spending tracker” on December 29, 2026 at 03:40:39 UTC. That catalog reading was taken after the upstream edit. We use it to select a phrase for review, not as evidence of a position at the time of the edit.

| Scope | Before | After | Verdict |
| --- | --- | --- | --- |
| [Upstream PR #269](https://github.com/rafsoh/dimeApp/pull/269) | “spending” occurs in the keyword field | It moves to the subtitle. The title still includes “Tracker”. | Kept |
| [Fork PR #1](https://github.com/ichbinhyeok/dimeApp/pull/1) | “spending” occurs in the subtitle | “Personal” replaces it and no other field retains it. | Review |

## Replay both in a clean checkout

Use Node.js 22.12 or newer, Git and a new working directory. Fetching these public commits needs a network connection. The comparison itself runs locally. The Git commands read the app history without checking it out or executing app code.

```sh
git clone --depth=1 --branch v1.6.0 https://github.com/ichbinhyeok/asodock-skills.git checks
git init history
cd history
git fetch --depth=1 https://github.com/rafsoh/dimeApp.git 68ae4ca881dde8f01bd2a3bf7d182d4c535dd6a7 c14e2ba02090fdc73a9700294434697464ba2eda
git fetch --depth=1 https://github.com/ichbinhyeok/dimeApp.git eb5b3561d7249331e85cc7667b6a8426af2df980 ef3229fec34097df0c0940319a9baf3eb7a8b21e
node ../checks/skills/aso-keyword-coverage/scripts/coverage.mjs --app 1635280255 --evidence ../checks/skills/aso-keyword-coverage/examples/dime.json --base 68ae4ca881dde8f01bd2a3bf7d182d4c535dd6a7 --head c14e2ba02090fdc73a9700294434697464ba2eda
node ../checks/skills/aso-keyword-coverage/scripts/coverage.mjs --app 1635280255 --evidence ../checks/skills/aso-keyword-coverage/examples/dime.json --base eb5b3561d7249331e85cc7667b6a8426af2df980 --head ef3229fec34097df0c0940319a9baf3eb7a8b21e
```

Expected review counts are 0 then 1. A check with `--fail-review` returns status 1 on the second pair. Without that flag both completed reports return 0. Exit 2 means unavailable input or evidence. A missing field is never interpreted as empty approved copy.

## Use your own listing

Use the app ID tied to the checkout and the full hash of each local commit. The checker reads name.txt, subtitle.txt and keywords.txt in fastlane/metadata/en-US, falling back to default for each absent file. Supply a different root with `--metadata ios/fastlane/metadata`. It does not read worktree changes. A result of “incomplete before” means the exact words were already missing across the fields before this change. Whole-word matching cannot determine what the store will index.

The [included sample](https://asodock.com/reports/us-app-keyword-coverage) uses the US web rows from the [source CSV](https://asodock.com/reports/us-keyword-overlap.csv). It excludes iTunes. The sample file includes the CSV checksum. When you provide `--evidence`, your local file replaces the sample. See the [example file](../skills/aso-keyword-coverage/examples/dime.json). Use the same US store, ID, UTC date and source across the file. Include observed organic positions with valid depths only. Never publish a private report without review.

To check current positions for your own approved terms in GitHub Actions, install [the dedicated Fastlane rank check](https://github.com/ichbinhyeok/asodock-fastlane-rank-check). To keep the comparison local without Git, [compare the two drafts](https://asodock.com/tools/app-store-metadata-diff). To check a fresh public result, use [an App Store lookup](https://asodock.com/tools/app-store-keyword-rank-checker).
