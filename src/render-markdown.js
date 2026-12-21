import { APPLICATION_URL, PROGRAM_URL, REPOSITORY_URL } from './constants.js';

const STATUS_LABELS = {
  supported: 'Supported',
  partial: 'Partial',
  limited: 'Limited',
  'applicant-input': 'Applicant input',
};

function escapeInline(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\`*_{}\[\]<>#+!~])/g, (character) => `\\${character}`);
}

function tableCell(value) {
  return escapeInline(value).replace(/\|/g, (character) => `\\${character}`);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function link(label, url) {
  const safe = safeUrl(url);
  const text = escapeInline(label);
  if (!safe) return text;
  return `[${text}](<${safe.replace(/[<>]/g, encodeURIComponent)}>)`;
}

function dateOnly(iso) {
  return typeof iso === 'string' && iso.length >= 10 ? iso.slice(0, 10) : 'unknown';
}

function utcTimestamp(iso) {
  return typeof iso === 'string' ? iso.replace(/\.\d{3}Z$/, 'Z') : 'unknown';
}

function releaseText(release) {
  if (!release) return 'None published in this window.';
  const label = release.prerelease ? `${release.tagName} (pre-release)` : release.tagName;
  const linked = link(label, release.url);
  return `${linked}, published ${dateOnly(release.publishedAt)}`;
}

/**
 * Render a report as a readable Markdown brief.
 *
 * @param {ReturnType<import('./report.js').buildReport>} report
 */
export function renderMarkdown(report) {
  const { repository: repo, metrics, community, assessment } = report;
  const lines = [];
  const description = repo.description ? ` — ${escapeInline(repo.description)}` : '';

  lines.push(`# MaintProof brief: ${escapeInline(repo.fullName)}`, '');
  lines.push(`> **Evidence snapshot:** ${report.generatedAt}`, '>');
  lines.push(`> **Repository:** ${link(repo.fullName, repo.url)}${description}`, '>');
  lines.push(`> **Public checks:** ${escapeInline(assessment.summary)}`, '');
  lines.push(
    'Independent, read-only brief built from public GitHub data. It is **not** an OpenAI eligibility decision or an application. [MaintProof](<' +
      safeUrl(REPOSITORY_URL) +
      '>) is not affiliated with or endorsed by OpenAI.',
    '',
  );

  lines.push('## Program context', '');
  lines.push(
    `[Codex for Open Source](<${PROGRAM_URL}>) supports maintainers of active public projects with meaningful usage, adoption, or ecosystem importance. Selected maintainers can receive six months of ChatGPT Pro with Codex, conditional Codex Security access, and API credits for qualifying open-source work. Details and terms can change: check the [official program page](<${PROGRAM_URL}>) and [application form](<${APPLICATION_URL}>).`,
    '',
  );

  lines.push('## Evidence checklist', '');
  lines.push('| Evidence area | Status | What the available data shows |');
  lines.push('| --- | --- | --- |');
  for (const signal of assessment.signals) {
    lines.push(
      `| ${tableCell(signal.label)} | ${STATUS_LABELS[signal.status]} | ${tableCell(signal.finding)} |`,
    );
  }
  lines.push('');
  lines.push(
    '**Status key:** Supported = public data meets the stated MaintProof check; Partial / Limited = evidence is incomplete; Applicant input = cannot be established from public metadata and needs a verifiable human claim.',
    '',
  );

  lines.push(`## Public record`, '');
  lines.push('### Adoption context (not a score)', '');
  lines.push('| Stars | Forks | Watchers | Contributors |');
  lines.push('| ---: | ---: | ---: | ---: |');
  const contributorsCell = metrics.contributors === null ? 'unavailable' : `${metrics.contributors}`;
  lines.push(
    `| ${repo.stars} | ${repo.forks} | ${repo.watchers} | ${contributorsCell} |`,
  );
  lines.push('');
  lines.push(
    'GitHub contributors are reported by the API and may include bots. Any very large repository history that GitHub cannot list is shown as "unavailable", never estimated. Stars and forks are context, never proof of adoption.',
    '',
  );

  lines.push(`### Activity: last 90 days (since ${utcTimestamp(report.method.windowStartRecent)})`, '');
  lines.push(`- **Default-branch commits:** ${metrics.commitsRecent}`);
  lines.push(`- **Merged pull requests:** ${metrics.mergedPullRequestsRecent}`);
  lines.push(`- **Issues opened:** ${metrics.issuesOpenedRecent}`);
  lines.push(`- **Issues closed:** ${metrics.issuesClosedRecent}`);
  lines.push(
    `- **Days since last push:** ${metrics.daysSinceLastPush === null ? 'unavailable' : metrics.daysSinceLastPush}`,
    '',
  );

  lines.push(`### Annual maintenance: last 365 days (since ${utcTimestamp(report.method.windowStartAnnual)})`, '');
  lines.push(`- **Merged pull requests:** ${metrics.mergedPullRequestsAnnual}`);
  const lowerBound = metrics.releasesTruncated ? '+' : '';
  lines.push(
    `- **GitHub Releases published:** ${metrics.releasesAnnual}${lowerBound} (${metrics.stableReleasesAnnual}${lowerBound} stable)`,
  );
  const releasePrefix = metrics.releasesTruncated ? 'Newest checked' : 'Latest';
  lines.push(`- **${releasePrefix} release:** ${releaseText(metrics.latestRelease)}`);
  lines.push(`- **${releasePrefix} stable release:** ${releaseText(metrics.latestStableRelease)}`);
  if (metrics.releasesTruncated) {
    lines.push(
      `- **Release list status:** truncated after checking ${metrics.releasesChecked} published releases. Counts with + are lower bounds; newest-checked entries may not be the overall newest releases.`,
    );
  }
  lines.push('');

  lines.push('### Repository and community hygiene', '');
  lines.push(
    `- **License:** ${repo.license ? escapeInline(repo.license.spdxId || repo.license.name || 'present but unrecognized') : 'none detected'}`,
  );
  lines.push(
    `- **Default branch:** ${escapeInline(repo.defaultBranch)}; **archived:** ${repo.archived ? 'yes' : 'no'}; **fork:** ${repo.fork ? 'yes' : 'no'}`,
  );
  lines.push(`- **Primary language:** ${repo.language ? escapeInline(repo.language) : 'not specified'}`);
  lines.push(
    `- **Community profile:** ${community.healthPercentage === null ? 'not available' : `${community.healthPercentage}%`} (GitHub health percentage)`,
  );
  lines.push(
    `- **Detected community files:** README ${community.readme ? 'yes' : 'no'}; contributing ${community.contributing ? 'yes' : 'no'}; code of conduct ${community.codeOfConduct ? 'yes' : 'no'}; issue template ${community.issueTemplate ? 'yes' : 'no'}; pull request template ${community.pullRequestTemplate ? 'yes' : 'no'}`,
  );
  lines.push(`- **GitHub Actions workflow files:** ${community.workflowsCount}`, '');

  lines.push('## Short evidence summary (edit before reuse)', '');
  lines.push(`> ${report.draftSummary.text}`, '');
  lines.push(
    `**${report.draftSummary.characterCount}/${report.draftSummary.maxCharacters} characters.** Replace every [bracketed] placeholder with a fact you can verify. This starter is for prose fields in funding or outreach forms; the current official application should always be checked directly.`,
    '',
  );

  lines.push('## Gaps and next steps', '');
  for (const step of report.nextSteps) lines.push(`- ${escapeInline(step)}`);
  lines.push('');

  lines.push('## What public data cannot establish', '');
  lines.push('- Your actual role, write access, or who reviews and merges changes.');
  lines.push('- Real-world usage, package downloads, private adopters, or why the project matters to the ecosystem.');
  lines.push('- Quality of reviews, security practice, or the importance of the work beyond visible GitHub signals.');
  lines.push('- Whether a discretionary program will select this project.', '');

  lines.push('## Method, sources, and limits', '');
  lines.push(
    `- **Window:** the 90-day and 365-day periods ending at the evidence snapshot above. Search totals and repository metadata are point-in-time.`,
  );
  lines.push(
    `- **Official sources:** [Codex for Open Source](${PROGRAM_URL}) and [application form](${APPLICATION_URL}). Program details were last checked by MaintProof contributors on 2026-12-21; re-check the official pages before applying.`,
  );
  lines.push('- **Public check rules:**');
  for (const [id, rule] of Object.entries(report.method.publicCheckRules)) {
    lines.push(`  - \`${id}\`: ${escapeInline(rule)}`);
  }
  lines.push(
    '- **Not measured automatically:** package downloads, dependents, private usage, review quality, write permission, or other importances that require context.',
  );
  lines.push(
    '- **Read-only:** this tool performs GET requests only and does not submit applications, modify repositories, or contact OpenAI.',
  );
  lines.push('');
  lines.push('### Limits of this brief', '');
  for (const limitation of report.limitations) lines.push(`- ${escapeInline(limitation)}`);
  lines.push('');
  lines.push('---', '');
  lines.push(
    `Generated by MaintProof v${report.tool.version}. Evidence is only as current and complete as the public record; verify before reuse.`,
    '',
  );

  return lines.join('\n');
}
