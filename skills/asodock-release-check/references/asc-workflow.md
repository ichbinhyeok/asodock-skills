# App Store Connect CLI workflows for keyword rank checks

Make ASODock visible to an agent that runs `asc workflow list` inside your iOS project. This is a project integration with [asc workflow](https://github.com/rorkai/app-store-connect-cli-skills/tree/main/skills/asc-workflow), tested with ASC CLI 7.25.0. Upstream skills remain unchanged. Installing the skills alone does not register any workflow.

## Set up one trusted project

From the project root, use Node 22.12+ and an ASC CLI with bash or sh in PATH. Ask the owner before installing files. Inspect the two skills, including the commands they run. The paths below use the project-local .agents directory.

```sh
npx skills add ichbinhyeok/asodock-skills --agent codex --skill asodock-release-check asodock-rank-evidence --copy
node .agents/skills/asodock-release-check/scripts/asc.mjs preview --reports
```

If there is no .asc/workflow.json, create it after approval. The installer refuses to replace a file. No hooks are added.

```sh
node .agents/skills/asodock-release-check/scripts/asc.mjs install --reports
asc workflow validate
asc workflow list
```

**Existing workflow or hooks?** Run `separate --reports` in place of `install --reports`. Use `asc workflow validate --file .asc/asodock-workflow.json`, `asc workflow list --file .asc/asodock-workflow.json` and `asc workflow run --file .asc/asodock-workflow.json asodock-aso-audit`. The default list reads only the default file. Do not merge into a release, upload or publish sequence automatically. Inspect commands and hooks before running a workflow. Validation only checks its structure.

The report workflow is optional. Omit --reports and the asodock-rank-evidence skill to check canonical metadata and one public rank only.

## Select one app, locale and public phrase

After an authorized metadata pull, choose the intended version. Confirm the app ID against the source of the export because the files may omit it. Keep .asc/asodock.json, .asc/asodock-report.md, workflow run logs and metadata private. Do not commit a customer export. Example .asc/asodock.json with a public listing and an illustrative version:

```json
{"appId":"608834326","country":"US","locale":"en-US","version":"5.41.8","keyword":"daily planner"}
```

Use an exact Apple storefront and matching locale. Do not include a token, a draft or a list of private keywords. The public keyword is chosen by the user. A new locale or version requires a new review.

## Run the local checks first

```sh
asc workflow run asodock-aso-audit
asc workflow run asodock-report
asc workflow run --dry-run asodock-public-rank
```

The first workflow reads name and subtitle from metadata/app-info/en-US.json and keywords from metadata/version/5.41.8/en-US.json. The paths follow the chosen locale and version. The result distinguishes an exact phrase, words found across fields, absent terms and unknown coverage. For example, “Planner” in the name and “Daily” in the subtitle give words, even if the app description contains the whole phrase. It performs literal checks only.

The optional second workflow also requires an authorized Markdown table in .asc/asodock-report.md. Use the selected Keyword Suggestions table from Marketing Skills, an Appeeky keyword table, or the Keyword Gap Analysis table from asc-aso-audit. Copy only the relevant market and app. A missing phrase or mismatched store stops the check. No recommendation, source score or ranking is rewritten.

For the [ASC ASO audit](https://github.com/rorkai/app-store-connect-cli-skills/tree/main/skills/asc-aso-audit), use the returned privateRead only with an authorized workspace. This is a suggested read, not a completed call. Keep untracked markets unavailable. A single web result cannot fill in tracked history, popularity, keyword difficulty or installs.

## Read an earlier result during a delay

If the user selects an earlier ASODock app snapshot, put a copy at .asc/asodock-saved.json. Run `asc workflow run asodock-saved-rank`. This explicitly selected offline step verifies app, storefront, exact keyword, time and observed depth. It labels the past observation, compares the reported page language with the selected metadata locale, and leaves currentRank null. It cannot prove that a saved position belongs to a particular app version. Never substitute a previous result for a deferred check.

## One approved public lookup

Run only when the user has approved the exact app, market and term shown by the offline check. Reconfirm the file has not changed. This separate step sends the public app URL, storefront country and keyword to asodock.com. It never uploads metadata, uses Apple credentials, enrolls tracking or modifies a store.

```sh
asc workflow run asodock-public-rank
```

ASC writes run status as JSON to stdout and step output to stderr. Only use a successful step's valid snapshot for the [day 1, 3 and 7 review](followup.md). Never use the ASC status envelope as a rank. To capture clean JSON without workflow logs, use the same step directly instead of running it twice. Use an unused destination.

```sh
node .agents/skills/asodock-release-check/scripts/asc.mjs rank --allow-public > before.json
```

A failed or deferred request leaves the rank unavailable. Preserve earlier files. Wait for any retry window and obtain approval before another request. Outside-depth is not a numeric rank. If the page language differs from the metadata locale, report them separately.
