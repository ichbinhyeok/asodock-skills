## Check a report before you ship

Try both synthetic examples from the installed skill directory, with no network connection.

```sh
node scripts/release.mjs sample astro
node scripts/release.mjs sample applyra
```

The first example pairs a fictional iOS app and Android package. The iOS file lists 34 for “expense tracker” without a source or depth. It stays under `external[].reportedRank`. Google Play still has no observation. The second example flags the last occurrence of “daily planner” from a synthetic #1 report, preserves “budget” with no current rank and excludes a Canadian row. These examples use generic columns. Neither vendor's export format has been verified with a customer file.

1. Copy [astro.json](../scripts/examples/astro.json) or [applyra.json](../scripts/examples/applyra.json) to a private scope file. Replace the app ID, store, country, language, release version and one to five selected phrases. Confirm every missing scope field from the original report. Use one app, market and language at a time. For an Android launch set `androidAppId` and set `confirmPair` to true only after confirming the pairing yourself. Translated candidates need a separate review.
2. Map the export to UTF-8 CSV or TSV. A `keyword` column is required. Optional fields are `appId, store, country, language, rank, previousRank, checkedAt, source, observedDepth, version`. See [the CSV](../scripts/examples/applyra.csv). Use ISO dates or timestamps with a time zone. Do not map a best rank to a current rank. Blank or `-` means unknown. Missing, invalid, excluded and duplicate rows are distinguished. Differing observations remain separate. Use at most 5,000 rows, 100 columns and 4 MB per input.
3. Preview locally. Use only files you trust and keep the output private, including approved phrases. For an iOS draft, supply `title`, `subtitle` and `keywordField` in both versions. For Android use `title` and `shortDescription`. An empty string is known empty. Missing fields leave coverage unknown.

```sh
node scripts/release.mjs keywords.tsv scope.json
```

### Before applying an ASC keyword diff

In an already authorized App Store Connect workspace, [ASC's read-only diff](https://github.com/rorkai/app-store-connect-cli-skills/blob/main/skills/asc-aso-audit/SKILL.md) compares local keywords with Apple. Use a private, unused output path. Set the same version and iOS app ID in your scope. Read `name` and `subtitle` from the applicable app-info JSON and `keywords` from the version JSON. Confirm the earlier fields from your own baseline. Set `locale` separately if it differs from the search language.

```sh
asc metadata keywords diff --app "APP_ID" --version "1.2.3" --platform IOS --dir "./metadata" --output json > private-diff.json
node scripts/release.mjs keywords.csv scope.json --asc private-diff.json
```

Stop here for review. The local check verifies one matching keyword update against `before.keywordField` and `after.keywordField`. It ignores paths in the diff. A new locale or incomplete diff needs manual review. Replay the whole check without Apple credentials using [the synthetic dry run](../scripts/examples/asc-diff.json).

```sh
node scripts/release.mjs scripts/examples/applyra.csv scripts/examples/applyra.json --asc scripts/examples/asc-diff.json
```

### Check an Applyra CSV against a Fastlane update

For two Fastlane snapshots remove `before` and `after` from the scope and provide the two locale directories explicitly. The local command reads iOS `name.txt`, `subtitle.txt` and `keywords.txt`, or Android `title.txt` and `short_description.txt`. Supply complete folders. For Git commits with a per-file default locale fallback see the [iOS Action](https://github.com/ichbinhyeok/asodock-fastlane-rank-check). Existing agent recommendations can supply a phrase. Keep their rationale and scores outside rank fields.

```sh
node scripts/release.mjs keywords.csv scope.json --fastlane old/en-US new/en-US
```

`coverage` distinguishes exact wording, a moved phrase, retained words, lost words, additions, existing gaps and unknowns. Unchanged indexed fields are skipped, including release-note-only edits. Literal coverage cannot predict indexing or rank changes.

### Recheck after a confirmed store update

Only after approving the target and terms, set `allowPublic` to true in your own scope and add `--allow-public` to the preview command. This sends the canonical public listing, country and selected phrases in one batch. The source CSV, private draft, version and previous ranks stay local. Inspect each `observations[]` entry's `dataStatus`, `source`, `checkedAt`, `language`, `observedDepth` and `rank`. Missing evidence and results outside the checked depth have a null rank. The process completing does not mean every row was observed.

Keep the response private. For a deferred row wait until `resume.notBefore`, then select only the pending terms and repeat with renewed permission. Confirm the live date and market yourself before checking again on days 1, 7 and 14. Compare only like-for-like readings. A web search limited to 12 results cannot show whether a reported #34 or #77 was lost. Nothing is posted, tracked or restored automatically.
