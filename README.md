# Forge Upgrade & Manifest Readiness Gate

When a developer or AI coding bot edits an Atlassian Forge `manifest.yml` or migrates a Connect app, one small change can silently force a major version bump that freezes auto-updates until every customer's IT admin manually clicks approve, or leave deprecated Connect modules that flash "This app might stop working soon" warnings across customer UIs. `forge-upgrade-gate` catches those upgrade traps before you deploy.

## Give This to Your AI Coding Bot

Paste this prompt into Grok Bot, Cursor, Claude Code, Codex, or any coding agent:

```text
Clone https://github.com/MikeysMolecules/forge-upgrade-gate and run forge-upgrade-gate against my Forge manifest.yml, diffed against my previously deployed manifest, plus my atlassian-connect.json if I have one, before every release or deploy, and stop if it exits 2.
```

CLI and reusable Node.js ESM module. It reads an Atlassian Forge `manifest.yml` (optionally diffed against the previously deployed manifest, and optionally checked against a Connect `atlassian-connect.json`) and reports, before release:

- changes that Atlassian documents as **major version upgrades**, which by default wait for each site admin to approve them,
- the **storage:app** scope addition reported in Atlassian Developer Community thread 100552,
- **Connect to Forge end of support (EOS) migration blockers** such as Connect modules that are still on Connect (threads 100817 and 103279).

License: MIT.

## Requirements

- Node.js 18 or newer. Zero dependencies, so no `npm install` is needed.
- Offline and deterministic. The only date input is `--now` (default: today in UTC), used to evaluate exception expiry.

## CLI usage

```bash
node bin/forge-upgrade-gate.js --manifest manifest.yml --prev released/manifest.yml
node bin/forge-upgrade-gate.js manifest.yml --prev old-manifest.yml --format md
node bin/forge-upgrade-gate.js --manifest manifest.yml --connect atlassian-connect.json --format json
node bin/forge-upgrade-gate.js --connect atlassian-connect.json          # Connect descriptor with no Forge manifest yet
node bin/forge-upgrade-gate.js manifest.yml --prev old.yml --exceptions exceptions.json --now 2026-12-24
```

| Option | Meaning |
| --- | --- |
| `--manifest <path>` or positional | Forge `manifest.yml` to check. Required unless `--connect` is given alone. |
| `--prev <path>` | Previously deployed manifest. Enables upgrade diff mode. |
| `--connect <path>` | Connect `atlassian-connect.json` for a Connect to Forge EOS readiness audit. |
| `--exceptions <path>` | JSON file of expiring exceptions. |
| `--format text\|md\|json` | Output format, default `text`. |
| `--now YYYY-MM-DD` | Date used for exception expiry, for deterministic CI and tests. |

Every output includes `elapsed_ms`.

## CI exit codes

| Code | Meaning |
| --- | --- |
| `0` | Clean, or only review/info findings. |
| `2` | At least one blocker: a major version / admin approval risk, a deploy blocker (deprecated sandbox runtime), a Connect EOS blocker, or an invalid or expired exception. |
| `1` | Usage error, unreadable file, malformed YAML, or invalid JSON. |

Severity levels: `blocker` (drives exit 2), `review` (needs a decision, exit stays 0), `info`.

## Checks

Diff mode (`--prev`):

- Scopes: added, removed, swapped, and elevated (`read:x` to `write:x`, `manage:x`, `delete:x`), with exact `added` / `removed` / `elevated` / `unchanged` lists. Added `storage:app` gets its own rule, `STORAGE_APP_ADDED`.
- External permissions: additions and swaps in `fetch.backend`, `fetch.client`, `images`, `scripts`, `styles`, `fonts`, `frames`, `media`; wildcards (`*`, `*.domain`); egress category changes; `inScopeEUD` false to true; `permissions.external.configurable.enabled`. A new `fetch.client` URL that already exists in `fetch.backend` is treated as minor, as documented.
- Content CSP options added or swapped; `unsafe-inline` / `unsafe-eval` reported as review.
- `app.licensing.enabled` turned on, providers added or removed, provider client ID changed, dynamic web triggers added or made dynamic.
- Remotes added or with changed `baseUrl` are reported as review, because Atlassian says most remote backend updates cause a major version but not all.

Any manifest:

- `runtime.name: sandbox` (deprecated; staging and production deploys blocked since February 28, 2025), unknown runtime values.
- Hybrid apps: `connectModules` present, missing `connectToForgeMigration` declaration, missing `app.connect.key` or `app.connect.remote`.

Connect audit (`--connect`):

- Connect modules not migrated to a Forge module (still under `connectModules`, or missing), matched by module key with the `jira:` / `confluence:` prefix ignored.
- Legacy Connect scopes (`READ`, `WRITE`, `ADMIN`, `ACT_AS_USER`, and others) and Connect scopes missing from the manifest.
- JWT authentication with lifecycle callbacks on the external `baseUrl`, non https `baseUrl`, connect remote `baseUrl` mismatch.
- Licensing mismatch between Connect `enableLicensing` and Forge `app.licensing.enabled`.
- A Connect descriptor with no Forge manifest is itself reported as a blocker.

## Expiring exceptions

```json
[
  {
    "rule_id": "STORAGE_APP_ADDED",
    "target": "permissions.scopes:storage:app",
    "approved_by": "release-owner",
    "until": "2027-01-31",
    "reason": "Major version bump planned and communicated to customer admins"
  }
]
```

- `rule_id`, `approved_by` and `until` (`YYYY-MM-DD`) are required. `target` is optional; omitted or `*` matches every finding of that rule. Otherwise it must equal the finding target exactly.
- An exception is valid through its `until` date, inclusive.
- An expired exception, or one missing `approved_by` or `until`, never suppresses anything and adds an `EXCEPTION_EXPIRED` or `EXCEPTION_INVALID` blocker (exit 2).

## Programmatic ESM usage

```js
import { analyzeForgeUpgrade } from "./src/checker.js";
import { parseYaml } from "./src/yaml.js";
import { readFileSync } from "node:fs";

const report = analyzeForgeUpgrade({
  manifest: parseYaml(readFileSync("manifest.yml", "utf8")),
  prevManifest: parseYaml(readFileSync("old-manifest.yml", "utf8")),
  exceptions: [],
  now: "2026-12-24",
});
console.log(report.exit_code, report.findings);
```

`analyzeForgeUpgrade({ manifest, prevManifest, connectDescriptor, exceptions, now })` returns the same report object that `--format json` prints (without `elapsed_ms`, which the CLI adds).

## Tests and verification

```bash
npm test                    # node --test test/*.test.js
bash scripts/verify_all.sh  # tests plus SAMPLE_CLI_OUTPUT.md and sample_output.json from real CLI runs
```

## Rule sources

- Forge app versions, major version upgrades: https://developer.atlassian.com/platform/forge/versions/
- Forge manifest permissions (scopes, content CSP, external egress, wildcards): https://developer.atlassian.com/platform/forge/manifest-reference/permissions/
- Forge manifest reference (connectModules, app.connect, runtime values): https://developer.atlassian.com/platform/forge/manifest-reference/
- Forge runtime (runtime.name is not a major version change): https://developer.atlassian.com/platform/forge/runtime-reference/
- Connect to Forge limitations and differences (licensing consistency, JWT vs FIT, lifecycle events): https://developer.atlassian.com/platform/adopting-forge-from-connect/limitations-and-differences
- Connect to Forge migration module and Connect EOS date January 31, 2027: https://developer.atlassian.com/platform/adopting-forge-from-connect/connect-to-forge-migration-module/
- Connect scopes: https://developer.atlassian.com/cloud/jira/platform/scopes-for-connect-apps/
- Connect descriptor (JWT authentication, lifecycle, baseUrl): https://developer.atlassian.com/cloud/jira/platform/connect-app-descriptor/
- Thread 100552, storage:app major version trap: https://community.developer.atlassian.com/t/major-version-trap-adding-storage-app-to-your-forge-manifest-requires-admin-approval-for-upgrades-made-after-april-30/100552
- Thread 100817, Connect EOS banner: https://community.developer.atlassian.com/t/new-this-app-might-stop-working-soon-banner-in-all-our-uis/100817
- Thread 103279, Connect EOS warnings and enterprise sales: https://community.developer.atlassian.com/t/atlassian-your-connect-eos-warnings-are-jeopardizing-enterprise-sales-for-real-now/103279
- Sandbox runtime deprecation: https://community.developer.atlassian.com/t/reminder-upcoming-sandbox-runtime-and-ui-kit-1-deprecations/89214

Note on thread 100552: Atlassian replied on May 6, 2026 that it treats the storage:app behavior as a bug, and posted on May 22, 2026 that the issue was resolved. The gate still flags any added scope, including `storage:app`, because adding a scope is documented as a major version upgrade. It does not claim the April 30 behavior is still in effect.

## Known limits

- The YAML parser covers the constructs Forge manifests use. Anchors, aliases, tags, and multiple documents are rejected with a line numbered error.
- The gate predicts documented version behavior from manifest content. `forge deploy --verbose` remains the authoritative check for whether a deployment creates a major version.

## Adversarial Testing

The gate has been tested against real Atlassian Forge manifests, including multi-line descriptions in Rovo agent, action, and workflow validator manifests.
It has also been red-teamed against 136+ adversarial manifest and CLI payloads, covering encoding, wildcard egress, scope formats, and exit code bypass attempts.
Regression tests for those cases run in CI on Node 20 and Node 22.

## Maintainer

Built and maintained by [Intergalactic Services Unlimited](https://intergalacticunlimited.com) (`info@intergalacticunlimited.com`). MIT licensed.
