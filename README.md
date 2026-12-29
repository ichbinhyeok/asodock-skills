# ASODock skills for ASO reports and release reviews

Two standalone Agent Skills for App Store and Google Play research. Install either on its own. Each folder includes a Node.js 22+ helper, local examples, instructions and its own references. No API key or preconfigured MCP required.

| Task | Install | Example prompt |
| --- | --- | --- |
| [Competitor report](skills/asodock-rank-evidence/SKILL.md) | `npx --yes skills add ichbinhyeok/asodock-skills --skill asodock-rank-evidence` | Add the two observed “private calendar” positions and their listing evidence to my existing US Google Play table. Use only the saved example. |
| [Subtitle change](skills/asodock-release-check/SKILL.md) | `npx --yes skills add ichbinhyeok/asodock-skills --skill asodock-release-check` | Review “Daily Planner” → “Daily Organizer” using the bundled example. Keep my PR review format. Which word merits a recheck after release? |

Select the target agent and project in the installer. For a pinned install, clone the `v1.0.0` tag and copy the desired directory from `skills/` into your client's skills folder. Keep its contents together.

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
