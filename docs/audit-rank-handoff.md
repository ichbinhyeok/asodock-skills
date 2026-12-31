# Fill a missing rank in an ASO audit

The supplied example comes from a public Brazilian Android listing audit that left keyword position unmeasured. A later Google Play web check put the audited package `com.caiodeiro.calcclt` at #23 of 30 for `calculadora de rescisão`. A separate package with the same title appeared at #3. Read the [source audit](https://github.com/caio-deiro/calc_recisao/blob/298e100a8ac3e2372fbdfc469b147ba5e83ad73d/docs/store/AUDITORIA.md) and the [reproduction](https://asodock.com/guides/aso-audit-keyword-rank-evidence).

## Try the saved row

From the repository root with Node.js 22.12 or later:

```sh
cd skills/asodock-rank-evidence
node scripts/evidence.mjs join "https://play.google.com/store/apps/details?id=com.caiodeiro.calcclt&hl=pt-BR" BR examples/brazil-audit-row.md examples/brazil-listing-observation.json
```

The command renders the observation time, source, rank and depth. It reads two local files and leaves the original report untouched. Run with `--json` for a structured result.

## Use your existing skills

| Where you are working | What to add |
| --- | --- |
| Marketing Skills `aso` | Keep the Competitor Comparison table. Use one ordered search if the question compares known app IDs. When only one target position is needed, check that listing directly. |
| ASC CLI `asc-aso-audit` | Finish the offline metadata checks. Add a dated public snapshot under the audit. Leave tracked rank history and Apple Ads popularity to the account and source the audit uses. |
| Appeeky `aso-audit` or another ASO pack | Keep the original position marked unmeasured if the report requires its provider. Add an independently sourced storefront observation under the report. |
| Expo `eas-app-stores` or an app template | Use the approved public listing after it is visible. Keep listing locale and country distinct. For an app still awaiting release, compare public competitors or check proposed iOS copy locally. |

The table describes independent add-on usage. The existing upstream packages are distributed by their maintainers.

## Check one public app in your own report

1. Select one row with an exact search phrase, storefront and public app URL. Confirm that the user wants to share those values. Keep draft copy, reports and account data local.
2. Use the read-only server at `https://asodock.com/mcp/public` from your existing client. Call `compare_public_keyword_ranks` with `appUrl`, `country` and `keyword`. No account is needed for the public check. Save the structured response if you want to use the local adapter.
3. Keep the exact app ID, rank or status, source, search language if supplied, UTC time and observed depth. An unavailable or deferred check leaves the current rank unmeasured. For a repeat reading, match the same source and exact search.

For a project-scoped file adapter, run `npx skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence` after reviewing the source. Save one result first. If you want daily checks afterward, use the [authenticated connection](https://asodock.com/integrations/codex) and confirm the app and keyword.

For an Expo starter or a reusable app template, copy the [optional project instructions](project-audit-instructions.md) into the existing agent instructions after review. Keep the ordinary EAS submit and ASC release paths in place.
