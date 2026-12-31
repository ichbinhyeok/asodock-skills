# App Store and Google Play keyword ranks in a Fastlane pull request

## Add positions to an ASO report you already have

Keep the original scores and recommendations. Add dated storefront evidence for a term you are about to remove. [Supported report formats and field checks](skills/asodock-rank-evidence/references/other-skills.md) include Marketing Skills, Appeeky, ASC CLI, ASOscan, Woody AI and keyword analyzer exports. These are independent file adapters.

Install the combined plugin with the Codex or Claude Code instructions below to connect the public read-only server. Or install just the standalone skill with `npx skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence`. Node.js 22.12+ can perform the same first lookup from an app link without a connected server.

> Check one phrase from this public app link. Add the observed position, date, depth and a same-use competitor to my existing audit. Keep the draft local. If the store is busy, save the retry time.

From the repository root, try a saved observation without a network request:

```sh
cd skills/asodock-rank-evidence
node scripts/evidence.mjs join 'https://play.google.com/store/apps/details?id=org.isoron.uhabits' US examples/audit.md examples/loop.json
node scripts/evidence.mjs guard 'https://play.google.com/store/apps/details?id=org.isoron.uhabits' US examples/before.json examples/after.json examples/loop.json
```

The inputs are a sample report, fictional edits and a dated public search. For a new approved lookup run `node scripts/rank.mjs start APP_URL US --allow-public > first.json`. Save stdout as UTF-8. A pending result can be resumed with `node scripts/rank.mjs resume first.json --allow-public > later.json`. Only the public listing and search parameters go to the hosted server. Report matching and wording checks run offline.

Which words can you remove from an iOS subtitle without losing coverage for a search you already rank for? Check the title, subtitle and keyword field together, then attach the saved position, source and date to your review. Three ASODock Agent Skills and a local CLI work without an API key or store login.

## Try one listing

With Node.js 22+ and npm, run either command from any project. The first install fetches code and a dated snapshot. The checker itself reads local files.

```sh
npx --yes github:ichbinhyeok/asodock-skills#v1.3.0 --app org.isoron.uhabits
npx --yes github:ichbinhyeok/asodock-skills#v1.3.0 --app 1499198946 --json
```

Loop Habit Tracker appeared in two of our 87 US Google Play web searches on December 29, 2026. The app was **#1 of 23** for “habit tracker” and **#3 of 19** for “goal tracker”. Add `--list tracked.txt` with one phrase per line to find which of those two you are missing. Unrelated private lines stay out of the output.

[Explore 3,111 app IDs in a browser](https://asodock.com/tools/app-keyword-finder) · [Inspect the 92 apps with multiple top tens](https://asodock.com/reports/us-app-keyword-coverage) · [Create a client report](https://asodock.com/tools/aso-report-builder)

The included sample covers 87 phrases per store, in the US, on one date. No match means we cannot tell. For your own recorded US positions use `--evidence saved.json`. For a current or non-US check use a specific public lookup with your approval.

## Review two commits

In an iOS Git checkout, substitute your listing ID and the full commit hashes. The script checks committed en-US fields with per-file default fallbacks in `fastlane/metadata`. It does not execute PR code, upload drafts or post comments.

```sh
npx --yes github:ichbinhyeok/asodock-skills#v1.3.0 --app 1499198946 --base BASE_SHA --head HEAD_SHA
```

| Real review | What happened | Result |
| --- | --- | --- |
| [Dime upstream #269](https://github.com/rafsoh/dimeApp/pull/269) | “spending” moved out of the keyword field and into the subtitle | Kept across the listing |
| [Dime fork #1](https://github.com/ichbinhyeok/dimeApp/pull/1#issuecomment-8173256855) | An illustrative subtitle edit removed the last “spending” | Review the phrase “spending tracker” |

Both runs use the same historical catalog observation for comparison. No change in installs or rank is inferred. [Replay both checks with exact commits](docs/fastlane-review.md) or [run an advisory check in GitHub Actions](https://github.com/ichbinhyeok/asodock-fastlane-rank-check).

## Install in a coding agent

**Claude Code** · Run this in Claude Code. It installs from the ASODock repository.

```text
/plugin install aso-review --marketplace ichbinhyeok/asodock-skills
```

**Codex** · Add the publisher's marketplace, then install the plugin.

```sh
codex plugin marketplace add ichbinhyeok/asodock-skills
codex plugin add aso-review@asodock
```

**Cursor and other skills clients** · Install only the skill you need. For a read-only, live MCP connection, use the [ASODock MCP setup](https://github.com/ichbinhyeok/asodock-mcp).

Try asking “Which US searches did org.isoron.uhabits appear for in the saved sample? Add the position, depth and date to my report. No live lookups.”

## Individual skills

| Task | Install | Example prompt |
| --- | --- | --- |
| [Keyword coverage](skills/aso-keyword-coverage/SKILL.md) | `npx --yes skills add ichbinhyeok/asodock-skills --skill aso-keyword-coverage` | Compare my list with searches observed for one package. |
| [Competitor report](skills/asodock-rank-evidence/SKILL.md) | `npx --yes skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence` | Add the two observed “private calendar” positions and their listing evidence to my existing US Google Play table. Use only the saved example. |
| [Subtitle change](skills/asodock-release-check/SKILL.md) | `npx --yes skills add ichbinhyeok/asodock-skills --skill asodock-release-check` | Review “Daily Planner” → “Daily Organizer” using the bundled example. Keep my PR review format. Which word merits a recheck after release? |

Select the target agent and project in the installer. For a pinned install, clone the `v1.1.0` tag and copy the desired directory from `skills/` into your client's skills folder. Keep its contents together.

## Try local evidence first

From the repository root, run either of these without an account or network access.

```sh
node skills/asodock-rank-evidence/scripts/rank.mjs format skills/asodock-rank-evidence/examples/private-calendar.json
node skills/asodock-release-check/scripts/rank.mjs format skills/asodock-release-check/examples/daily-planner.json
```

The [calendar observation](skills/asodock-rank-evidence/examples/private-calendar.json) comes from the [public report kit](https://asodock.com/developers/assets/asodock-rank-evidence.zip). The [planner observation](skills/asodock-release-check/examples/daily-planner.json) was recorded on the public API. Dates and depths belong to their own searches.

## Bring your own listing

> I authorize a public ASODock check for [public listing URL], [country] and “[exact phrase]”. Add the result to the existing release review. Keep my metadata draft local.

The helper sends only the canonical listing, country and phrase with a comparison request when `--allow-public` is present. Keep private data out of command history. If the lookup fails, report it as unavailable and honor retry hints. No account writes, tracking or posting. Run `node --test` for offline checks.

[Compare metadata locally](https://asodock.com/tools/app-store-metadata-diff) · [Standalone CLI](https://github.com/ichbinhyeok/asodock-cli) · [Public MCP](https://github.com/ichbinhyeok/asodock-mcp)
