import { APPLICATION_URL, PROGRAM_URL, VERSION } from './constants.js';
import { buildDraftSummary } from './draft.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const numberFormat = new Intl.NumberFormat('en-US');

function fmt(value) {
  return numberFormat.format(value);
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

function daysBetween(earlierIso, laterIso) {
  if (!earlierIso) return null;
  const earlier = Date.parse(earlierIso);
  const later = Date.parse(laterIso);
  if (!Number.isFinite(earlier) || !Number.isFinite(later)) return null;
  return Math.max(0, Math.floor((later - earlier) / DAY_MS));
}

function isRecognizedLicense(license) {
  return Boolean(
    license?.spdxId && !['NOASSERTION', 'OTHER'].includes(license.spdxId.toUpperCase()),
  );
}

function communityMissingLabels(community) {
  const checks = [
    ['readme', 'README'],
    ['contributing', 'CONTRIBUTING'],
    ['codeOfConduct', 'code of conduct'],
    ['issueTemplate', 'issue template'],
    ['pullRequestTemplate', 'pull request template'],
  ];
  return checks.filter(([key]) => !community[key]).map(([, label]) => label);
}

function publicSignals(repository, metrics, community) {
  const recognizedLicense = isRecognizedLicense(repository.license);
  const licenseLabel = repository.license
    ? repository.license.spdxId || repository.license.name || 'unrecognized'
    : 'none detected';

  // 1. Public, openly licensed project.
  const openProblems = [];
  let openStatus = 'supported';
  if (repository.archived) {
    openStatus = 'limited';
    openProblems.push('The repository is archived.');
  } else if (!recognizedLicense) {
    openStatus = 'partial';
    openProblems.push(
      repository.license
        ? `GitHub did not identify a standard open-source license (${licenseLabel}).`
        : 'No license was detected, so the public code is not clearly open source.',
    );
  }
  if (repository.fork) {
    if (openStatus === 'supported') openStatus = 'partial';
    openProblems.push('This is a fork; substantial independent maintenance should be explained.');
  }
  const openFinding = openProblems.length
    ? `Public repository. ${openProblems.join(' ')}`
    : `Public, unarchived, and licensed under ${repository.license.spdxId}.`;

  // 2. Recent default-branch activity.
  const commits = metrics.commitsRecent;
  const lastPush = metrics.daysSinceLastPush;
  let recentStatus = 'limited';
  if (commits > 0 && lastPush !== null && lastPush <= 90) recentStatus = 'supported';
  else if (commits > 0 || (lastPush !== null && lastPush <= 365)) recentStatus = 'partial';
  const pushText =
    lastPush === null
      ? 'last push time unavailable'
      : `last push ${fmt(lastPush)} ${plural(lastPush, 'day')} ago`;
  const recentFinding =
    commits > 0
      ? `${fmt(commits)} default-branch ${plural(commits, 'commit')} in the last 90 days; ${pushText}.`
      : `No default-branch commits in the last 90 days; ${pushText}.`;

  // 3. Visible contribution, triage, and release workflow.
  const mergedRecent = metrics.mergedPullRequestsRecent;
  const mergedAnnual = metrics.mergedPullRequestsAnnual;
  const closedRecent = metrics.issuesClosedRecent;
  const releasesAnnual = metrics.releasesAnnual;
  let workflowStatus = 'limited';
  if (mergedAnnual > 0 && (closedRecent > 0 || releasesAnnual > 0)) workflowStatus = 'supported';
  else if (mergedAnnual > 0 || closedRecent > 0 || releasesAnnual > 0 || metrics.releasesTruncated) {
    workflowStatus = 'partial';
  }
  const releaseClause = metrics.releasesTruncated
    ? `release list truncated after ${fmt(metrics.releasesChecked)} published entries (${fmt(releasesAnnual)}+ in 365 days among checked)`
    : `${fmt(releasesAnnual)} GitHub ${plural(releasesAnnual, 'release')} in 365 days`;
  const workflowFinding =
    `${fmt(mergedRecent)} merged pull ${plural(mergedRecent, 'request')} in 90 days ` +
    `(${fmt(mergedAnnual)} in 365 days); ${fmt(closedRecent)} ${plural(closedRecent, 'issue')} closed in 90 days; ` +
    `${releaseClause}; ` +
    `${fmt(community.workflowsCount)} workflow ${plural(community.workflowsCount, 'file')} detected.`;

  return [
    {
      id: 'open-source',
      kind: 'public-check',
      label: 'Public and openly licensed',
      status: openStatus,
      finding: openFinding,
      evidence: [
        { label: 'License', value: repository.license ? licenseLabel : 'None detected' },
        { label: 'Archived', value: repository.archived ? 'Yes' : 'No' },
        { label: 'Fork', value: repository.fork ? 'Yes' : 'No' },
      ],
    },
    {
      id: 'recent-activity',
      kind: 'public-check',
      label: 'Recent default-branch activity',
      status: recentStatus,
      finding: recentFinding,
      evidence: [
        { label: 'Commits in last 90 days', value: fmt(commits) },
        { label: 'Days since last push', value: lastPush === null ? 'Unavailable' : fmt(lastPush) },
      ],
    },
    {
      id: 'maintenance-workflow',
      kind: 'public-check',
      label: 'Visible contribution and release workflow',
      status: workflowStatus,
      finding: workflowFinding,
      evidence: [
        { label: 'Merged PRs in last 365 days', value: fmt(mergedAnnual) },
        { label: 'Issues closed in last 90 days', value: fmt(closedRecent) },
        {
          label: 'GitHub Releases in last 365 days',
          value: metrics.releasesTruncated ? `${fmt(releasesAnnual)}+ (lower bound)` : fmt(releasesAnnual),
        },
      ],
    },
  ];
}

function applicantSignals(repository, metrics) {
  const homepage = repository.homepage ? `Declared homepage: ${repository.homepage}.` : 'No homepage declared.';
  const topics = repository.topics.length
    ? `Declared topics: ${repository.topics.join(', ')}.`
    : 'No topics declared.';
  const stars = `${fmt(repository.stars)} ${plural(repository.stars, 'star')}`;
  const forks = `${fmt(repository.forks)} ${plural(repository.forks, 'fork')}`;
  const adoptionContext =
    metrics.contributors === null
      ? `${stars} and ${forks} are public context, not proof of adoption. GitHub could not list contributors for this very large repository.`
      : `${stars}, ${forks}, and ${fmt(metrics.contributors)} ${plural(metrics.contributors, 'contributor')} are public context, not proof of adoption.`;

  return [
    {
      id: 'usage-adoption',
      kind: 'applicant-input',
      label: 'Meaningful usage or adoption',
      status: 'applicant-input',
      finding: adoptionContext,
      evidence: [
        { label: 'Stars', value: fmt(repository.stars) },
        { label: 'Forks', value: fmt(repository.forks) },
        {
          label: 'Contributors',
          value:
            metrics.contributors === null
              ? 'Unavailable (GitHub could not list contributors)'
              : fmt(metrics.contributors),
        },
      ],
    },
    {
      id: 'ecosystem-role',
      kind: 'applicant-input',
      label: 'Clear ecosystem importance',
      status: 'applicant-input',
      finding: `Describe the concrete dependency, integration, standard, or workflow this project enables. ${homepage} ${topics}`,
      evidence: [
        { label: 'Description', value: repository.description || 'None provided' },
        { label: 'Homepage', value: repository.homepage || 'None declared' },
        { label: 'Topics', value: repository.topics.join(', ') || 'None declared' },
      ],
    },
    {
      id: 'maintainer-role',
      kind: 'applicant-input',
      label: 'Primary or core maintainer role',
      status: 'applicant-input',
      finding:
        'Confirm that you are a primary or core maintainer with write access. The public GitHub API cannot verify permissions.',
      evidence: [
        { label: 'Role', value: 'Self-confirmed by applicant' },
        { label: 'Write access', value: 'Not publicly verifiable' },
      ],
    },
  ];
}

function buildNextSteps(repository, metrics, community) {
  const steps = [];
  const recognizedLicense = isRecognizedLicense(repository.license);

  if (repository.archived) {
    steps.push(
      'The repository is archived. Explain its current status or point reviewers to the actively maintained successor.',
    );
  }
  if (repository.fork) {
    steps.push(
      'This repository is a fork. Document the independent work you maintain and why it matters separately from upstream.',
    );
  }
  if (!recognizedLicense) {
    steps.push(
      repository.license
        ? `Clarify the licensing situation: GitHub could not identify a standard license (${repository.license.spdxId || repository.license.name || 'unknown'}).`
        : 'Add a recognized open-source license if you have the rights to do so.',
    );
  }
  if (metrics.commitsRecent === 0) {
    steps.push(
      'No default-branch commits were found in the last 90 days. If maintenance happens elsewhere, link that history; otherwise make the work visible on the default branch.',
    );
  } else if (metrics.daysSinceLastPush !== null && metrics.daysSinceLastPush > 90) {
    steps.push(
      `The last push was ${fmt(metrics.daysSinceLastPush)} days ago. Show current maintenance or explain the project's cadence.`,
    );
  }
  if (metrics.mergedPullRequestsAnnual === 0) {
    steps.push(
      'No merged pull requests were found in the last 365 days. Surface recent contribution examples, or explain your collaboration model if outside PRs are not part of it.',
    );
  }
  if (metrics.issuesOpenedRecent > 0 && metrics.issuesClosedRecent === 0) {
    steps.push(
      'Issues were opened in the last 90 days but none were closed. Show how you triage and respond, or link the tracker you actually use.',
    );
  } else if (metrics.issuesOpenedRecent === 0 && metrics.issuesClosedRecent === 0) {
    steps.push(
      'No issue activity was found in the last 90 days. Link to the tracker where maintenance conversations happen, if it is not GitHub Issues.',
    );
  }
  if (metrics.releasesTruncated && metrics.releasesAnnual === 0) {
    steps.push(
      'The GitHub release list was truncated before any releases from the last 12 months were counted. Check the release page directly rather than assuming there were none.',
    );
  } else if (!metrics.releasesTruncated && metrics.releasesAnnual === 0) {
    steps.push(
      'No GitHub Releases were found in the last 12 months. If you ship through a package registry or rolling updates, link that release history.',
    );
  }

  const missing = communityMissingLabels(community);
  if (missing.length) {
    steps.push(
      `Community files not detected: ${missing.join(', ')}. Adding them makes contributing and reporting safer; they are hygiene signals, not a substitute for maintenance evidence.`,
    );
  }
  if (community.workflowsCount === 0) {
    steps.push(
      'No GitHub Actions workflow was detected. If CI, review automation, or release automation exists elsewhere, link it.',
    );
  }

  steps.push(
    'Add verifiable adoption and ecosystem evidence: package downloads, dependents, named integrations, documentation references, or user reports with links. Do not rely on stars alone.',
  );
  steps.push(
    'Confirm your primary or core maintainer role and write access yourself. MaintProof cannot verify private permissions or submit the application for you.',
  );
  return steps;
}

/**
 * Turn a collected snapshot into a factual report with transparent public
 * checks, explicit applicant-only items, and no eligibility guess.
 *
 * @param {object} snapshot
 */
export function buildReport(snapshot) {
  const { repository, community, releases: releaseData, contributors } = snapshot;
  const activity = snapshot.activity;
  const metrics = {
    commitsRecent: activity.commitsRecent,
    mergedPullRequestsRecent: activity.mergedPullRequestsRecent,
    mergedPullRequestsAnnual: activity.mergedPullRequestsAnnual,
    issuesOpenedRecent: activity.issuesOpenedRecent,
    issuesClosedRecent: activity.issuesClosedRecent,
    releasesAnnual: releaseData.publishedAnnual,
    stableReleasesAnnual: releaseData.stableAnnual,
    latestRelease: releaseData.latest,
    latestStableRelease: releaseData.latestStable,
    releasesTruncated: releaseData.truncated,
    releasesChecked: releaseData.checkedCount,
    contributors: contributors.count,
    daysSinceLastPush: daysBetween(repository.pushedAt, snapshot.collectedAt),
  };

  const checks = publicSignals(repository, metrics, community);
  const applicantItems = applicantSignals(repository, metrics);
  const signals = [...checks, ...applicantItems];
  const publicChecks = { supported: 0, partial: 0, limited: 0, total: checks.length };
  for (const check of checks) publicChecks[check.status] += 1;

  const parts = [`${publicChecks.supported} of ${publicChecks.total} public-data checks supported`];
  if (publicChecks.partial) parts.push(`${publicChecks.partial} partial`);
  if (publicChecks.limited) parts.push(`${publicChecks.limited} limited`);
  parts.push(`${applicantItems.length} items need applicant evidence`);

  const draftSummary = buildDraftSummary({
    generatedAt: snapshot.collectedAt,
    repository,
    metrics,
  });

  return {
    schemaVersion: 1,
    generatedAt: snapshot.collectedAt,
    tool: { name: 'MaintProof', version: VERSION },
    program: {
      name: 'Codex for Open Source',
      url: PROGRAM_URL,
      applicationUrl: APPLICATION_URL,
      independenceNotice:
        'MaintProof is independent and not affiliated with or endorsed by OpenAI. This brief is not an eligibility decision.',
    },
    repository,
    metrics,
    community,
    assessment: {
      publicChecks,
      applicantInputItems: applicantItems.length,
      summary: `${parts.join('; ')}.`,
      signals,
    },
    nextSteps: buildNextSteps(repository, metrics, community),
    draftSummary,
    limitations: [
      'Only public GitHub data is used. Private repositories, access roles, and write permissions cannot be verified.',
      'Stars, forks, contributors, and other public counts provide context, not proof of adoption or official eligibility thresholds.',
      "The public-data checks are MaintProof's transparent heuristics, not an OpenAI score or eligibility determination. Selection is discretionary.",
      'GitHub Releases are one distribution channel; package registries, downloads, downstream dependents, and third-party integrations are not collected automatically.',
      'GitHub caps its paginated release list at 1,000 entries. When the list is truncated, release counts are lower bounds and the newest checked release may not be the overall newest.',
      'Search totals and repository metadata are point-in-time and may change or lag.',
      'MaintProof only performs read-only GitHub API requests. It never submits an application or contacts OpenAI.',
    ],
    method: {
      activityWindows: { recentDays: activity.recentDays, annualDays: activity.annualDays },
      windowStartRecent: activity.recentStart,
      windowStartAnnual: activity.annualStart,
      publicCheckRules: {
        'open-source': 'Supported when public, not archived, and carrying a recognized SPDX license; a fork or unclear license downgrades it.',
        'recent-activity': 'Supported with at least one default-branch commit in the last 90 days and a push in the last 90 days.',
        'maintenance-workflow': 'Supported with at least one merged pull request in 365 days plus a closed issue in 90 days or a GitHub Release in 365 days.',
      },
      verification: snapshot.verification,
    },
  };
}
