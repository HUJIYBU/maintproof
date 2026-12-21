const MAX_CHARS = 500;

function countCharacters(text) {
  return [...text].length;
}

/**
 * Build a short, factual starter paragraph. It deliberately contains
 * bracketed placeholders so the applicant must add human-verified claims.
 *
 * @param {object} report
 * @returns {{ text: string, characterCount: number, maxCharacters: number, containsPlaceholders: boolean }}
 */
export function buildDraftSummary(report) {
  const { repository: repo, metrics } = report;
  const date = report.generatedAt.slice(0, 10);
  const spdx = repo.license?.spdxId;
  const recognizedLicense = spdx && !['NOASSERTION', 'OTHER'].includes(spdx);
  const licensePhrase = recognizedLicense ? ` a public ${spdx}-licensed project` : ' a public project';
  const intro = `I am a [primary/core] maintainer of ${repo.fullName},${licensePhrase}.`;
  const adoption =
    metrics.contributors === null
      ? `As of ${date}, it has ${repo.stars} stars and ${repo.forks} forks.`
      : `As of ${date}, it has ${repo.stars} stars, ${repo.forks} forks, and ${metrics.contributors} contributors.`;
  const recent = `In the last 90 days: ${metrics.commitsRecent} commits, ${metrics.mergedPullRequestsRecent} merged PRs, and ${metrics.issuesClosedRecent} issues closed.`;
  // A truncated GitHub release list only proves a lower bound, so omit it
  // rather than presenting a partial count as an exact achievement.
  const annual = metrics.releasesTruncated
    ? ''
    : `We published ${metrics.releasesAnnual} releases in the last 12 months.`;
  const ask = '[Add one verified use case or dependency, with a link.]';

  const candidates = [
    [intro, adoption, recent, annual, ask],
    [intro, adoption, recent, ask],
    [intro, adoption, ask],
    [`I am a [primary/core] maintainer of ${repo.fullName}. As of ${date}, it has ${repo.stars} stars. ${ask}`],
  ].map((parts) => parts.filter(Boolean).join(' '));

  let text = candidates.at(-1);
  for (const candidate of candidates) {
    if (countCharacters(candidate) <= MAX_CHARS) {
      text = candidate;
      break;
    }
  }
  // The final fallback remains short even for GitHub's maximum repository name length.
  if (countCharacters(text) > MAX_CHARS) {
    text = `I am a [primary/core] maintainer of ${repo.fullName}. ${ask}`;
  }

  return {
    text,
    characterCount: countCharacters(text),
    maxCharacters: MAX_CHARS,
    containsPlaceholders: text.includes('['),
  };
}
