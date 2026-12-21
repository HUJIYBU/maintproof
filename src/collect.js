import { GitHubApiError, hasNextPage } from './github.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 90;
const ANNUAL_DAYS = 365;
const RELEASES_PER_PAGE = 100;
const MAX_RELEASE_PAGES = 10;

export class RepositoryVisibilityError extends Error {
  constructor(fullName, visibility) {
    super(
      `MaintProof only reports on public repositories. ${fullName} is ${visibility || 'not confirmed public'}. Remove access to private repositories or choose a public project.`,
    );
    this.name = 'RepositoryVisibilityError';
  }
}

function normalizeRepository(data) {
  return {
    fullName: data.full_name,
    url: data.html_url || `https://github.com/${data.full_name}`,
    description: data.description || '',
    homepage: data.homepage || '',
    language: data.language || null,
    topics: Array.isArray(data.topics) ? data.topics : [],
    visibility: data.visibility || 'public',
    stars: data.stargazers_count ?? 0,
    forks: data.forks_count ?? 0,
    watchers: data.subscribers_count ?? 0,
    openIssuesAndPullRequests: data.open_issues_count ?? 0,
    createdAt: data.created_at || null,
    pushedAt: data.pushed_at || null,
    defaultBranch: data.default_branch || 'main',
    archived: Boolean(data.archived),
    fork: Boolean(data.fork),
    license: data.license
      ? { spdxId: data.license.spdx_id || null, name: data.license.name || null }
      : null,
  };
}

function normalizeRelease(release) {
  if (!release) return null;
  return {
    tagName: release.tag_name || release.name || 'release',
    name: release.name || release.tag_name || 'release',
    publishedAt: release.published_at,
    url: release.html_url || null,
    prerelease: Boolean(release.prerelease),
  };
}

function isPublicRepository(data) {
  return data?.private === false && (data.visibility === undefined || data.visibility === 'public');
}

function searchTimestamp(date) {
  // GitHub search date qualifiers accept ISO 8601 timestamps to second precision.
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function isIssueTemplateFile(entry) {
  const name = entry?.name || '';
  return (
    entry?.type === 'file' &&
    /\.(?:md|ya?ml)$/i.test(name) &&
    !/^config\.ya?ml$/i.test(name)
  );
}

function expectArrayOrMissing(data, label) {
  if (data === null) return [];
  if (!Array.isArray(data)) {
    throw new GitHubApiError(`GitHub returned an unexpected ${label} response.`, {
      kind: 'response',
    });
  }
  return data;
}

async function collectContributors(client, contributorsPath) {
  try {
    return { count: await client.countPages(contributorsPath), available: true, reason: null };
  } catch (error) {
    // Some very large repositories return a plain 403 for this optional list
    // rather than a rate-limit response. Keep the rest of the brief usable.
    if (
      error instanceof GitHubApiError &&
      error.status === 403 &&
      error.kind === 'http' &&
      /contributor list is too large|too large to list contributors/i.test(error.message)
    ) {
      return {
        count: null,
        available: false,
        reason: 'GitHub could not list contributors because the repository history is too large.',
      };
    }
    throw error;
  }
}

/**
 * Gather a point-in-time snapshot using public, read-only GitHub REST data.
 *
 * `asOf` is the snapshot clock. The CLI passes the current time. Repository
 * metadata and stars are fetched live; activity queries are bounded by both
 * the window start and `asOf`, so callers should not pass a historical date and
 * present live metadata as historical fact.
 *
 * @param {import('./github.js').GitHubClient} client
 * @param {{ owner: string, repo: string, fullName?: string, asOf?: Date }} input
 */
export async function collectRepository(client, { owner, repo, fullName, asOf = new Date() }) {
  if (!(asOf instanceof Date) || Number.isNaN(asOf.getTime())) {
    throw new TypeError('asOf must be a valid Date.');
  }

  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const { data: repoData } = await client.get(base);
  if (!isPublicRepository(repoData)) {
    throw new RepositoryVisibilityError(
      repoData?.full_name || fullName || `${owner}/${repo}`,
      repoData?.visibility || (repoData?.private ? 'private' : 'not confirmed public'),
    );
  }
  const repository = normalizeRepository(repoData);

  const recentStart = new Date(asOf.getTime() - RECENT_DAYS * DAY_MS);
  const annualStart = new Date(asOf.getTime() - ANNUAL_DAYS * DAY_MS);
  const recentRange = `${searchTimestamp(recentStart)}..${searchTimestamp(asOf)}`;
  const annualRange = `${searchTimestamp(annualStart)}..${searchTimestamp(asOf)}`;
  const scope = `repo:${repository.fullName}`;
  const mergedPRsRecentQuery = `${scope} is:pr is:merged merged:${recentRange}`;
  const mergedPRsAnnualQuery = `${scope} is:pr is:merged merged:${annualRange}`;
  const issuesOpenedQuery = `${scope} is:issue created:${recentRange}`;
  const issuesClosedQuery = `${scope} is:issue is:closed closed:${recentRange}`;

  const commitsPath =
    `${base}/commits?sha=${encodeURIComponent(repository.defaultBranch)}` +
    `&since=${encodeURIComponent(recentStart.toISOString())}` +
    `&until=${encodeURIComponent(asOf.toISOString())}`;
  const contributorsPath = `${base}/contributors?anon=1`;

  const [
    commitsRecent,
    contributorsResult,
    mergedPRsRecent,
    mergedPRsAnnual,
    issuesOpenedRecent,
    issuesClosedRecent,
    releasesResult,
    communityResult,
    workflowsResult,
    issueTemplateDirResult,
  ] = await Promise.all([
    client.countPages(commitsPath, { allow409: true }),
    collectContributors(client, contributorsPath),
    client.searchCount(mergedPRsRecentQuery),
    client.searchCount(mergedPRsAnnualQuery),
    client.searchCount(issuesOpenedQuery),
    client.searchCount(issuesClosedQuery),
    collectReleases(client, base, annualStart, asOf),
    client.get(`${base}/community/profile`, { allow404: true }),
    client.get(`${base}/contents/.github/workflows?per_page=100`, { allow404: true }),
    client.get(`${base}/contents/.github/ISSUE_TEMPLATE?per_page=100`, { allow404: true }),
  ]);

  const profile = communityResult.data;
  if (profile !== null && (typeof profile !== 'object' || Array.isArray(profile))) {
    throw new GitHubApiError('GitHub returned an unexpected community profile response.', {
      kind: 'response',
    });
  }
  const files = profile?.files || {};
  const workflowEntries = expectArrayOrMissing(workflowsResult.data, 'workflow list');
  const issueTemplateEntries = expectArrayOrMissing(
    issueTemplateDirResult.data,
    'issue template list',
  );

  return {
    collectedAt: asOf.toISOString(),
    repository,
    activity: {
      recentDays: RECENT_DAYS,
      annualDays: ANNUAL_DAYS,
      recentStart: recentStart.toISOString(),
      annualStart: annualStart.toISOString(),
      commitsRecent,
      mergedPullRequestsRecent: mergedPRsRecent,
      mergedPullRequestsAnnual: mergedPRsAnnual,
      issuesOpenedRecent,
      issuesClosedRecent,
    },
    releases: releasesResult,
    contributors: contributorsResult,
    community: {
      healthPercentage: Number.isFinite(profile?.health_percentage)
        ? profile.health_percentage
        : null,
      readme: Boolean(files.readme),
      contributing: Boolean(files.contributing),
      codeOfConduct: Boolean(files.code_of_conduct || files.code_of_conduct_file),
      issueTemplate: Boolean(files.issue_template) || issueTemplateEntries.some(isIssueTemplateFile),
      pullRequestTemplate: Boolean(files.pull_request_template),
      workflowsCount: workflowEntries.filter(
        (entry) => entry?.type === 'file' && /\.ya?ml$/i.test(entry.name || ''),
      ).length,
    },
    verification: {
      repositoryApi: `${client.apiBase}${base}`,
      searchQueries: [
        { label: 'mergedPullRequestsRecent', query: mergedPRsRecentQuery },
        { label: 'mergedPullRequestsAnnual', query: mergedPRsAnnualQuery },
        { label: 'issuesOpenedRecent', query: issuesOpenedQuery },
        { label: 'issuesClosedRecent', query: issuesClosedQuery },
      ],
      commitsUrl: `${client.apiBase}${commitsPath}`,
      requestedAs: fullName || `${owner}/${repo}`,
    },
  };
}

async function collectReleases(client, base, annualStart, asOf) {
  const checked = [];
  let page = 1;
  let truncated = false;

  while (page <= MAX_RELEASE_PAGES) {
    const { data, headers } = await client.get(
      `${base}/releases?per_page=${RELEASES_PER_PAGE}&page=${page}`,
    );
    if (!Array.isArray(data)) {
      throw new GitHubApiError('GitHub returned an unexpected release list response.', {
        kind: 'response',
      });
    }
    const items = data;
    for (const release of items) {
      if (!release?.draft && release?.published_at) {
        checked.push(normalizeRelease(release));
      }
    }
    if (!hasNextPage(headers.get('link'))) break;
    if (page === MAX_RELEASE_PAGES) {
      truncated = true;
      break;
    }
    page += 1;
  }

  const start = annualStart.getTime();
  const end = asOf.getTime();
  const annual = checked.filter((release) => {
    const published = Date.parse(release.publishedAt);
    return published >= start && published <= end;
  });
  const byNewest = (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  const stable = annual.filter((release) => !release.prerelease).sort(byNewest);
  const allSorted = [...annual].sort(byNewest);

  return {
    publishedAnnual: annual.length,
    stableAnnual: stable.length,
    latest: allSorted[0] || null,
    latestStable: stable[0] || null,
    truncated,
    checkedCount: checked.length,
  };
}
