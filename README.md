<p align="center">
  <img src="assets/banner.svg" alt="MaintProof — evidence-backed briefs, not vanity metrics" width="100%">
</p>

<p align="center">
  <a href="https://github.com/HUJIYBU/maintproof/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/HUJIYBU/maintproof/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/node-%E2%89%A522-3c873a">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1fa8a0">
  <img alt="Runtime dependencies: 0" src="https://img.shields.io/badge/runtime%20dependencies-0-22a6c7">
</p>

# MaintProof

**Turn public GitHub history into an honest, evidence-backed maintainer brief.**

MaintProof is a zero-dependency CLI for maintainers who need to explain why their open-source project deserves support. It was built with OpenAI's [Codex for Open Source](https://developers.openai.com/community/codex-for-oss) program in mind and is useful for funding, sponsorship, and outreach forms more broadly.

Most dashboards answer *“how many stars?”*. MaintProof answers a better question: **what can this project actually evidence, what is missing, and what must a human substantiate?**

> [!IMPORTANT]
> MaintProof is independent and **not affiliated with, endorsed by, or an official tool of OpenAI or GitHub**. A report is not an eligibility decision, a score, or an application. It never submits anything for you.

## Why MaintProof

Maintainer funding reviews look for real usage, ecosystem importance, and active maintenance. A wall of number-go-up metrics is weak evidence. MaintProof helps you:

- **Start from verifiable facts.** Every brief records a snapshot time and the 90-day and 365-day windows behind its counts.
- **Separate signals from stories.** Stars and forks are shown as context. Three explicit public checks cover licensing, recent activity, and visible maintenance workflows.
- **Name what the API cannot prove.** Real adoption, ecosystem role, and your write access stay explicitly marked *Applicant input* instead of being guessed.
- **Leave with a next step.** Gaps produce concrete suggestions, and a 500-character summary starter uses bracketed placeholders for facts only you can verify.
- **Stay honest by design.** There is no acceptance score, no engagement automation, and no "make my repo look eligible" mode.

[See a complete example brief](examples/pallets-click.md) generated from the public record of `pallets/click` on 2026-12-21.

## Quick start

Requires **Node.js 22 or newer**. There are no runtime dependencies and no build step.

```bash
# Run straight from GitHub
npx github:HUJIYBU/maintproof pallets/click

# Write a Markdown brief
npx github:HUJIYBU/maintproof pallets/click --output brief.md

# Emit machine-readable JSON
npx github:HUJIYBU/maintproof pallets/click --format json --output brief.json
```

Replace `pallets/click` with your own public repository. URLs and `.git` suffixes work too:

```bash
npx github:HUJIYBU/maintproof https://github.com/owner/repo.git
```

From a clone:

```bash
git clone https://github.com/HUJIYBU/maintproof.git
cd maintproof
node bin/maintproof.js owner/repo
```

### Options

| Option | Purpose |
| --- | --- |
| `-f, --format <markdown\|json>` | Output format; defaults to Markdown. |
| `-o, --output <file>` | Write the brief to a file instead of stdout. |
| `-h, --help` | Show help. |
| `-v, --version` | Show the version. |

`GITHUB_TOKEN` or `GH_TOKEN` may be set to an optional read-only token for higher API rate limits. MaintProof does not accept tokens as command-line options, because command-line arguments can leak into shell history and process listings.

## What the brief contains

1. **Program context**, with links to the official program and application form.
2. **An evidence checklist** covering six areas and their statuses.
3. **The public record**: adoption context, 90-day activity, 365-day maintenance, release data, and community hygiene.
4. **A short evidence summary starter** with its character count and explicit placeholders.
5. **Gaps and next steps**, plus what public data cannot establish.
6. **Method, sources, and limits**, including the exact MaintProof rules and reproducible search queries in JSON output.

Typical Markdown output is about 100 lines. JSON includes every field used to build it.

## How the public checks work

| Check | Supported when | Downgraded when |
| --- | --- | --- |
| **Public and openly licensed** | The repository is public, not archived, and has a recognized SPDX license. | Archived → Limited. Fork or unrecognized/missing license → Partial. |
| **Recent default-branch activity** | At least one default-branch commit in the last 90 days and a push in the last 90 days. | One signal present → Partial; none → Limited. |
| **Visible contribution and release workflow** | At least one merged pull request in 365 days, plus at least one issue closed in 90 days or one GitHub Release in 365 days. | Some activity → Partial; none → Limited. |

These are **MaintProof's transparent heuristics**, not OpenAI's rubric. The program has no MaintProof-style score, and selection is discretionary. The report always shows the underlying counts and rules so you can disagree with the snapshot or update it.

The remaining three areas — **usage/adoption evidence**, **ecosystem importance**, and **maintainer role/write access** — are always marked *Applicant input*. MaintProof will not turn a star count into a claim that real users depend on your project.

## Data used

MaintProof makes read-only `GET` requests to the public GitHub REST API:

- repository metadata, public visibility, license, archive/fork state, stars, forks, watchers, and last push. Private or internal repositories are refused before any other API call, even if a token can read them;
- default-branch commits in the last 90 days;
- merged pull requests in the last 90 and 365 days;
- issues opened and closed in the last 90 days;
- published GitHub Releases in the last 365 days (GitHub caps its paginated release list at 1,000 checked entries; truncated counts are shown as lower bounds and "latest" becomes "newest checked");
- contributors (large totals are shown exactly when GitHub lists them; if GitHub refuses a very large contributor list, the count is shown as `unavailable`, never estimated or turned into zero);
- GitHub's community profile and detected community files, including directory-based issue templates;
- `.github/workflows` files.

A typical report takes 11 API requests. More release pages may add requests. It does not use GraphQL, a browser, scraping, or an LLM at runtime.

## Privacy, safety, and rate limits

- **Read-only:** the client exposes `GET` only. It cannot star, comment, open issues, edit files, or submit an application.
- **No telemetry:** MaintProof does not send reports anywhere. Output stays in your terminal or the file you name.
- **Token handling:** a token is read from the environment, sent only to the configured GitHub API base, and never printed in the report. Use a fine-grained read-only token or a classic token with no scopes. Do not paste tokens into reports, issues, or screenshots.
- **Untrusted metadata:** repository descriptions, topics, and release names are escaped before they are placed in Markdown.
- **Rate limits:** unauthenticated GitHub access is limited. When a limit is reached, MaintProof reports the reset time and suggests a read-only token. Search API limits are lower and separate.

`GITHUB_API_URL` can point the tool at a compatible API base for testing. If you set it, the configured token is sent to that base. Do not point it at a host you do not trust. Never run MaintProof with an untrusted token attached to a repository you do not control.

## What MaintProof will not do

- It will not decide or promise that you are eligible.
- It will not submit, email, or contact OpenAI or any other program.
- It will not buy, farm, or fabricate stars, downloads, contributors, or users.
- It will not count private adoption or package downloads that it cannot verify.
- It will not hide a gap by replacing a missing license, stale activity, or lack of releases with a vague positive label.
- It will not replace the official program terms. Read them before applying.

## Applying to Codex for Open Source

The program currently offers selected maintainers six months of ChatGPT Pro with Codex, conditional Codex Security access, and API credits through the Codex Open Source Fund. It is aimed at core maintainers and people running active, widely used public projects; projects with a clear ecosystem role can also apply and explain that role.

Read [the application notes](docs/CODEX_FOR_OSS.md) for a practical checklist, the official form fields observed on 2026-12-21, and how to use MaintProof honestly. Program details can change, so always check the [official program page](https://developers.openai.com/community/codex-for-oss) and [official form](https://openai.com/form/codex-for-oss/).

> Generating a brief does not make a new repository competitive. If a project has no real users, maintenance history, or ecosystem role yet, build that evidence first. MaintProof is meant to make real work legible, not to dress up an empty project.

## Development

```bash
git clone https://github.com/HUJIYBU/maintproof.git
cd maintproof
npm test
node bin/maintproof.js --help
```

Tests are offline and use Node's built-in test runner plus mock GitHub responses. `npm run test:single` runs them in one process for restricted sandboxes. There is nothing to install because runtime and test dependencies are both zero.

The code is intentionally small:

| Path | Responsibility |
| --- | --- |
| `src/github.js` | Read-only GitHub client, pagination counts, rate-limit errors. |
| `src/collect.js` | Gathers one point-in-time snapshot. |
| `src/report.js` | Public checks, applicant-only items, next steps, and report schema. |
| `src/draft.js` | The 500-character evidence summary starter. |
| `src/render-markdown.js` | Human-readable Markdown with metadata escaping. |
| `src/cli.js`, `bin/maintproof.js` | Argument parsing, output, exit codes. |

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Good contributions include better documentation, additional tests, translations, and carefully justified data sources. For security reports, follow [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © MaintProof contributors.
