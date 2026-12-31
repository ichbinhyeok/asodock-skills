# Check a release from an agent or GitHub Actions

## Claude Code, Cursor and Gemini CLI

From the app project, choose the clients you use. Omit the other names. Review the installer before accepting it.

    npx skills add ichbinhyeok/asodock-skills --skill asodock-release-check --agent claude-code cursor gemini-cli --copy

With skills 1.13.1 the Claude Code copy lives in .claude/skills/asodock-release-check. Cursor and Gemini CLI share .agents/skills/asodock-release-check. Restart the client in the project. Try the following from the installed skill directory with Node 22.12+.

    node scripts/followup.mjs 2026-12-30T09:00:00Z examples/daily-planner.json

The example uses a hypothetical release time. The [release guide](../skills/asodock-release-check/references/followup.md) explains how to collect and compare your own data.

| Client | Example request |
| --- | --- |
| Claude Code | Use asodock-release-check on this Fastlane diff. Keep my draft local. Identify one protected term and ask before taking a public baseline. |
| Cursor | Review the saved before.json and day1.json for my confirmed release time. Which checkpoint should I collect next? |
| Gemini CLI | Use asodock-release-check to compare the same country and keyword before and after release. State what is missing and leave tracking off. |

## GitHub Actions

[Copy this manual workflow](../examples/release-followup.yml) into .github/workflows/release-followup.yml on the default branch of a trusted repository. It reads one search from release-ranks/before.json in that project. Use only snapshots you are happy for anyone with repository and artifact access to read. Use the local command for sensitive searches.

1. Save an approved public comparison from rank.mjs compare with --snapshot to release-ranks/before.json before shipping. Review the file before committing it. Keep private drafts, keys and account exports out of the repository.
2. Select the workflow on the trusted default branch and enter the actual market release timestamp in UTC. Leave lookup off to read snapshots only. Review the app, market and term in before.json before authorizing a lookup.
3. Run with lookup enabled when due. At most one request goes to ASODock. Download the results artifact within 14 days. It contains timeline.json and, if newly measured, day1.json, day3.json or day7.json. Keep only the new snapshot alongside before.json in release-ranks for the next run. Check it in yourself after review. Do not rename missed or early observations to fill a gap.
4. The job has read-only repository permissions. It never commits, posts to a PR, enables billing or triggers a recurring job. An unavailable or stale response fails the lookup step. Retain the original evidence and respect any retry delay.

Use a separate folder or branch for each release, adjusting the workflow directory for that release. Do not combine files for different searches.
