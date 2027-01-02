# ASO skills for App Store and Google Play keyword rank checks

## Protect ranked terms before publishing a listing edit

With the public MCP connected, try this prompt for a public iOS app you approve.

> Use find_saved_app_keywords with store ios, country GB, appId 6443918070 and searchSource native. From the observed results, list up to five phrases worth checking before a title edit. Include each rank, observation time, language, depth and recheckUrl. If the archive has no matching evidence, report its coverage. Keep draft metadata local.

Use the same [CLI baseline](https://github.com/ichbinhyeok/asodock-cli#check-terms-before-editing-a-title-or-subtitle) as evidence for a local Fastlane or metadata comparison. To monitor selected terms, [open the tracker](https://asodock.com/tools/rank-tracker), use the same app and storefront, and confirm the phrases to track.

## Turn one public app link into a release review

After approving one public listing and one phrase inferred from it, run the first command in a UTF-8 shell. The second command reads the saved JSON offline. Omit `--link` to keep the search out of browser URLs.

```sh
npx --yes github:ichbinhyeok/asodock-cli#v1.6.0 start https://apps.apple.com/us/app/id1499198946 --allow-public > first.json
npx --yes github:ichbinhyeok/asodock-cli#v1.6.0 review first.json --link
```

For the same check in [Codex](https://asodock.com/integrations/codex), ask the connected agent to call `compare_public_keyword_ranks` with `{"appUrl":"https://apps.apple.com/us/app/id1499198946","country":"US"}`. For local stdio add `confirmPublic: true` after approval. A second listing phrase is an unmeasured candidate. A deferred result may exit with code 2 and still save a checkpoint. Keep any older evidence dated. Retry only after the stated time with permission. Confirm tracking separately.

From the installed asodock-rank-evidence directory, run `node scripts/rank.mjs review first.json` to prepare the same offline review.

Take one keyword from an ASO audit and check where your app and a rival appear in the same search. Keep the original report and draft on your machine. No API key or store account required.

[Check your own app in a browser](https://asodock.com/tools/keyword-recheck?via=repo_skills#check) · [Send one public HTTP request without installing a skill](skills/asodock-rank-evidence/references/one-search.md)

To add observed ranks to an existing report, install just the evidence skill.

```sh
npx skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence
```

> Preview one row from my report. Ask before sending the public app link, market and phrase. Return the position, source, UTC time and depth. Keep private notes local.

[Preview a row locally](skills/asodock-rank-evidence/references/one-search.md#check-a-report-row) from Marketing Skills' Keyword Suggestions, an Appeeky competitor table or an ASC CLI audit. These independent integrations leave your other data providers in place.

[Choose another skill](#individual-skills) or [set up daily tracking](#check-an-app-link-and-track-one-keyword-with-mcp). Free covers five keywords for one app in one market. [Review Starter](https://asodock.com/pricing?via=repo_skills) for additional markets or keywords.

[Review a local export, Fastlane folders or an ASC keyword diff](skills/asodock-release-check/references/import.md) with the standalone release-check skill. Its synthetic examples need no credentials.

## App Store Connect CLI integration for ASO audits

For an existing Marketing Skills, Appeeky or Expo report, [fill one unmeasured audit row](docs/audit-rank-handoff.md) with the bundled Brazil example or a public observation of your own.

[Add ASODock to the project's asc workflow list](skills/asodock-release-check/references/asc-workflow.md). After setup an agent can discover the available checks from the project itself. Keep an existing release workflow intact. This integration runs independently of the upstream skills.

| Task | ASC command after setup |
| --- | --- |
| Check a keyword against the name, subtitle and keyword field in an ASC metadata pull | `asc workflow run asodock-aso-audit` |
| Check a selected Marketing Skills, Appeeky or asc-aso-audit Markdown row locally | `asc workflow run asodock-report` |
| Read a dated result when a new lookup is unavailable | `asc workflow run asodock-saved-rank` |
| Preview the separate public lookup without running it | `asc workflow run --dry-run asodock-public-rank` |

## Check an app link and track one keyword with MCP

Try this with the [public ASO MCP server](https://asodock.com/agents?via=repo_skills) on an agent that supports remote HTTP tools. A public lookup needs no account or API key.

> Check https://play.google.com/store/apps/details?id=org.isoron.uhabits for “habit tracker” on Google Play in the US. Report the position, result depth, source and UTC time. Stop before saving or tracking.

| Goal | Connection | First action |
| --- | --- | --- |
| Check my app once | https://asodock.com/mcp/public | Use `compare_public_keyword_ranks` with the public app URL. Include country and keyword when known. |
| Track it daily | https://asodock.com/mcp/quickstart | Sign in with workspace access. Check existing terms, then approve listing monitoring for a new app before `register_app`. |

[First registration, keyword enrollment and readback](skills/asodock-release-check/references/followup.md#if-the-user-wants-automatic-daily-tracking) use the same private connection. A saved term can still be waiting for its first daily measurement.

## Recheck a release on days 1, 3 and 7

This is the local skill timeline. If you also choose release monitoring in the ASODock workspace, it uses days 1, 7 and 14 after the confirmed store date.

[Review the release timeline](skills/asodock-release-check/references/followup.md) in Claude Code, Cursor or Gemini CLI. [Install for each client or run the GitHub Actions workflow](docs/release-followup.md). Keep the pre-release snapshot and return with the actual release time. Checkpoints carry the original source, observation time and sample depth.

    npx skills add ichbinhyeok/asodock-skills --skill asodock-release-check --agent claude-code cursor gemini-cli --copy

> Check the term we protected in this release. Read the saved snapshots first. Show missed checks and the next UTC time. Ask before sending the public search or enabling daily tracking.

## Add positions to an ASO report you already have

Keep the original scores and recommendations. Add dated storefront evidence for a term you are about to remove. [Supported report formats and field checks](skills/asodock-rank-evidence/references/other-skills.md) include Marketing Skills, Appeeky, ASC CLI, ASOscan, Woody AI and keyword analyzer exports. These are independent file adapters.

The optional combined plugin includes a read-only public MCP connection. The individual skills install as files only. Or install just the standalone skill with `npx skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence`. Node.js 22.12+ can perform the same first lookup from an app link without a connected server.

> Check one phrase from this public app link. Add the observed position, date, depth and a same-use competitor to my existing audit. Keep the draft local. If the store is busy, save the retry time.

From the repository root, try a saved observation without a network request:

```sh
cd skills/asodock-rank-evidence
node scripts/evidence.mjs join 'https://play.google.com/store/apps/details?id=org.isoron.uhabits' US examples/audit.md examples/loop.json
node scripts/evidence.mjs guard 'https://play.google.com/store/apps/details?id=org.isoron.uhabits' US examples/before.json examples/after.json examples/loop.json
```

The inputs are a sample report, fictional edits and a dated public search. For a new approved lookup run `node scripts/rank.mjs start APP_URL US --allow-public > first.json`. Save stdout as UTF-8. A pending result can be resumed with `node scripts/rank.mjs resume first.json --allow-public > later.json`. Only the public listing and search parameters go to the hosted server. Report matching and wording checks run offline.

Which words can you remove from an iOS subtitle without losing coverage for a search you already rank for? Check the title, subtitle and keyword field together, then attach the saved position, source and date to your review. Four ASODock Agent Skills and a local CLI work without an API key or store login.

## Try one listing

With Node.js 22.12+ and npm, run either command from any project. The first install fetches code and a dated snapshot. The checker itself reads local files.

```sh
npx --yes github:ichbinhyeok/asodock-skills#v1.6.1 --app org.isoron.uhabits
npx --yes github:ichbinhyeok/asodock-skills#v1.6.1 --app 1499198946 --json
```

Loop Habit Tracker appeared in two of our 87 US Google Play web searches on December 29, 2026. The app was **#1 of 23** for “habit tracker” and **#3 of 19** for “goal tracker”. Add `--list tracked.txt` with one phrase per line to find which of those two you are missing. Unrelated private lines stay out of the output.

[Explore 3,111 app IDs in a browser](https://asodock.com/tools/app-keyword-finder?via=repo_skills) · [Inspect the 92 apps with multiple top tens](https://asodock.com/reports/us-app-keyword-coverage?via=repo_skills) · [Create a client report](https://asodock.com/tools/aso-report-builder?via=repo_skills)

The included sample covers 87 phrases per store, in the US, on one date. No match means we cannot tell. For your own recorded US positions use `--evidence saved.json`. For a current or non-US check use a specific public lookup with your approval.

## Review two commits

In an iOS Git checkout, substitute your listing ID and the full commit hashes. The script checks committed en-US fields with per-file default fallbacks in `fastlane/metadata`. It does not execute PR code, upload drafts or post comments.

```sh
npx --yes github:ichbinhyeok/asodock-skills#v1.6.1 --app 1499198946 --base BASE_SHA --head HEAD_SHA
```

| Real review | What happened | Result |
| --- | --- | --- |
| [Dime upstream #269](https://github.com/rafsoh/dimeApp/pull/269) | “spending” moved out of the keyword field and into the subtitle | Kept across the listing |
| [Dime fork #1](https://github.com/ichbinhyeok/dimeApp/pull/1#issuecomment-8173256855) | An illustrative subtitle edit removed the last “spending” | Review the phrase “spending tracker” |

Both runs use the same historical catalog observation for comparison. No change in installs or rank is inferred. [Replay both checks with exact commits](docs/fastlane-review.md) or [run an advisory check in GitHub Actions](https://github.com/ichbinhyeok/asodock-fastlane-rank-check).

## Check a competitor or a new country

For US web results only, match a second ID in the **same** searches. Keep unmatched positions unknown. Two apps with the same name can have different IDs. No competitor keyword field is inferred.

```sh
npx --yes github:ichbinhyeok/asodock-skills#v1.6.1 --app org.isoron.uhabits --rival com.oristats.habitbull
npx --yes github:ichbinhyeok/asodock-skills#v1.6.1 --app 1499198946 --rival 1438388363 --json
```

Loop and HabitBull appeared at #1 and #5 of 23 for “habit tracker”, then #3 and #7 of 19 for “goal tracker”. These are different phrases, not changes over time. Use [the localization skill](skills/compare-app-store-keyword-localization/SKILL.md) for Japan, Brazil or an explicitly approved public comparison. [Compare result overlap](https://asodock.com/tools/keyword-overlap?via=repo_skills) · [Inspect market evidence](https://asodock.com/reports/app-store-keyword-localization?via=repo_skills)

## Install in a coding agent

Use `npx skills add ichbinhyeok/asodock-skills --list` to inspect names. The command without `--list` lets you select a project and client. Installation places skill files in the selected project. It does not connect an account or run an agent. Set up [public MCP](https://github.com/ichbinhyeok/asodock-mcp) separately only if wanted.

### Optional combined plugin

The plugin includes all four skills and the read-only public ASODock MCP server. Use one of these routes if you also want the server configuration. Public tool calls can send the approved storefront inputs. Keep drafts and account credentials local.

Codex CLI (tested with 0.160.0)

```sh
codex plugin marketplace add ichbinhyeok/asodock-skills
codex plugin add aso-review@asodock
```

Claude Code CLI (tested with 2.1.358)

```sh
claude plugin install aso-review --marketplace ichbinhyeok/asodock-skills
```

Restart the client. For a file-only install in Codex, Claude Code or Cursor use the skill selector above. Do not install both variants into the same environment.

Try asking “Which US searches did org.isoron.uhabits appear for in the saved sample? Add the position, depth and date to my report. No live lookups.”

## Individual skills

| Task | Install | Example prompt |
| --- | --- | --- |
| [Keyword coverage](skills/aso-keyword-coverage/SKILL.md) | `npx skills add ichbinhyeok/asodock-skills --skill aso-keyword-coverage` | Compare my list with searches observed for one package. |
| [Competitor report](skills/asodock-rank-evidence/SKILL.md) | `npx skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence` | Add the two observed “private calendar” positions and their listing evidence to my existing US Google Play table. Use only the saved example. |
| [Keyword localization](skills/compare-app-store-keyword-localization/SKILL.md) | `npx skills add ichbinhyeok/asodock-skills --skill compare-app-store-keyword-localization` | Compare my ID across the saved US and Japan searches. |
| [Subtitle change](skills/asodock-release-check/SKILL.md) | `npx skills add ichbinhyeok/asodock-skills --skill asodock-release-check` | Review “Daily Planner” → “Daily Organizer” using the bundled example. Keep my PR review format. Which word merits a recheck after release? |

Select the target agent and project in the installer. For a pinned install, clone the `v1.6.1` tag and copy the desired directory from `skills/` into your client's skills folder. Keep its contents together.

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

[Compare metadata locally](https://asodock.com/tools/app-store-metadata-diff?via=repo_skills) · [Standalone CLI](https://github.com/ichbinhyeok/asodock-cli) · [Public MCP](https://github.com/ichbinhyeok/asodock-mcp)

## Try a saved localization example

Try the companion CLI with Node.js 22.12+ to compare saved results from Japan.

```sh
npx --yes github:ichbinhyeok/asodock-cli#v1.6.0 localize sample JP 1499198946
```

> Which competing apps appear for both “daily planner” and “一日の予定” in Japan? Check my app by ID. Use the saved results only.

On December 29, 2026, the two Japanese App Store web top tens shared **one ID**, 1528015231. Structured (1499198946) was #1 of 11 for the English phrase and absent from 12 local results. Substitute your iOS ID. A missing row says nothing about demand. Recheck the same phrases after release before deciding what to track.

Install all four skills with `npx skills add ichbinhyeok/asodock-skills`. [Copy a project example](docs/project-recipes.md) · [Install an individual skill](#individual-skills)

[Compare listing drafts](https://asodock.com/tools/app-store-metadata-diff?via=repo_skills) · [Check an ASC diff or Fastlane change offline](https://github.com/ichbinhyeok/asodock-cli/blob/v1.6.0/README.md#check-a-report-before-you-ship)
