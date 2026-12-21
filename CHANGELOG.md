# Changelog

All notable changes to MaintProof are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-21

### Added

- Zero-dependency CLI and programmatic exports for generating maintainer evidence briefs from public GitHub data.
- Read-only GitHub REST collection for repository metadata, default-branch commits, merged pull requests, issues, releases, contributors, community files, workflow files, and directory-based issue templates.
- Explicit refusal of private or internal repositories before collecting further data.
- Timezone-aware search ranges and commit `until` bounds so activity windows share the snapshot clock.
- Honest lower-bound handling when GitHub's release list is truncated at 1,000 entries, and graceful `unavailable` handling when GitHub refuses a very large contributor list.
- Retry-After support for secondary and HTTP 429 rate limits.
- Strict validation of JSON and list responses so a malformed or non-JSON success body is an explicit error, not silently treated as zero activity.
- A six-area evidence checklist with three explicit public-data heuristics and three applicant-only items that are never inferred from metadata.
- 90-day and 365-day activity summaries, release details, gaps, next steps, and limitations.
- A 500-character evidence summary starter with bracketed placeholders that require human verification.
- Markdown and JSON output, optional read-only token support through environment variables, actionable rate-limit errors, and safe escaping of untrusted repository metadata.
- Offline unit and mocked integration tests using Node's built-in test runner.
- English and Simplified Chinese READMEs, an application guide for Codex for Open Source, project governance documents, issue forms, and CI.
