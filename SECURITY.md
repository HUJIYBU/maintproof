# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |
| Earlier | No |

## Reporting a vulnerability

Please report security issues privately through the repository's **Security → Report a vulnerability** page:

<https://github.com/HUJIYBU/maintproof/security/advisories/new>

If that channel is unavailable, open a minimal issue asking a maintainer for a private contact route — without vulnerability details, tokens, or personal data. Do not disclose the issue publicly before a fix or mitigation is available.

Please include the affected version, a description of the impact, reproduction steps, and any suggested mitigation. Never include real access tokens or private repository data. Maintainers will acknowledge the report as soon as reasonably possible and coordinate disclosure with you.

## Security model and scope

MaintProof is a read-only CLI that requests public GitHub REST data.

- It makes `GET` requests only. It must never add methods that modify repositories, star projects, post comments, or submit applications.
- Access tokens are optional, read from `GITHUB_TOKEN` or `GH_TOKEN`, and sent only to the configured API base as an `Authorization` header. The default base is `https://api.github.com`. Setting `GITHUB_API_URL` redirects requests and the token; only use trusted values.
- Tokens are not written to reports, stdout, stderr, or tests. Do not pass tokens as command-line arguments.
- Repository descriptions, topics, licenses, and release names are untrusted metadata and are escaped before Markdown rendering.
- Runtime dependencies are zero. Development and CI tooling should remain minimal and reviewed.
- Reports are computed locally and are not uploaded by MaintProof.

### Out of scope

- Inaccurate, delayed, capped, or unavailable data returned by GitHub's API.
- GitHub rate limits, account suspension, or platform-side abuse handling.
- A user choosing to publish their own report or secrets.
- Issues that require an attacker to already control the user's environment or dependency supply chain without a project-specific weakness.
- Decisions made by OpenAI or any funding program.

## Safe usage

- Use a fine-grained token limited to public repositories read-only, or a classic token with no scopes.
- Never put a token in a report, issue, screenshot, or pull request.
- Read the token-handling notes in the README before setting `GITHUB_API_URL` or using a non-default endpoint.
- Treat sample reports as public examples, not as your own application material.
