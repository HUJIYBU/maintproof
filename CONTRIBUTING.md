# Contributing to MaintProof

Thanks for helping make open-source maintenance more legible. Contributions of code, tests, docs, translations, and careful critique are welcome.

## Ground rules

- Be respectful and specific. Read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Keep MaintProof **read-only**. The GitHub client must not gain write, star, comment, or application-submission methods.
- Keep claims factual. Do not add inflated metrics, fake engagement, an eligibility score, or language implying OpenAI or GitHub endorsement.
- Do not add real tokens, private repository data, or personal information to issues, tests, fixtures, or sample reports.
- Prefer no dependencies. If one is truly needed, explain why in the pull request.

## Development setup

You need **Node.js 22 or newer** and Git. There is nothing to install: runtime and test dependencies are both zero.

```bash
git clone https://github.com/HUJIYBU/maintproof.git
cd maintproof
npm test
node bin/maintproof.js --help
node bin/maintproof.js pallets/click --output /tmp/click-brief.md
```

`npm run test:single` runs the same tests in one process if your sandbox blocks child processes. Live GitHub commands are optional and consume real API rate-limit quota; use them sparingly.

## Good contributions

- **Bug reports:** include the command, expected and actual behaviour, Node version, and redacted output. Never include a token.
- **Tests:** add a regression test for bug fixes. Tests should be deterministic and offline; mock GitHub HTTP responses instead of relying on live data.
- **Data sources:** first explain what the source proves, what it cannot prove, its rate-limit cost, and how it should be labelled. Add failure handling and tests. Do not silently turn a proxy metric into "adoption".
- **Renderer changes:** preserve escaping for repository-controlled metadata and keep the report's limitations visible.
- **Documentation and translations:** fix unclear wording, add real examples, or keep `README.zh-CN.md` in sync with material changes to `README.md`.

## Pull requests

1. Open an issue for a substantial change so the approach can be discussed first.
2. Keep each pull request focused.
3. Run `npm test` and, when packaging-related files change, `npm pack --dry-run`.
4. Update the relevant docs and add a `CHANGELOG.md` entry for user-visible changes.
5. Confirm that no tokens, private data, or misleading claims were introduced.

In the description, state what changed, why it matters, and what you verified. Small pull requests with clear reasoning are easier to review and merge.

## Security and conduct

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), not in a public issue. Report conduct concerns to the maintainers through GitHub's [Report abuse](https://github.com/contact/report-abuse) flow if a private project channel is not available.

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Maintainers may edit or remove contributions that violate it or undermine the project's factual, read-only purpose.
