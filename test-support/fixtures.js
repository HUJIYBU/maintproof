const latestRelease = {
  tagName: 'v2.1.0',
  name: 'v2.1.0',
  publishedAt: '2026-11-02T00:00:00.000Z',
  url: 'https://github.com/acme/widget/releases/tag/v2.1.0',
  prerelease: false,
};

const latestStable = { ...latestRelease };

export function makeSnapshot(overrides = {}) {
  const base = {
    collectedAt: '2026-12-21T12:00:00.000Z',
    repository: {
      fullName: 'acme/widget',
      url: 'https://github.com/acme/widget',
      description: 'A small, useful widget.',
      homepage: 'https://example.org/widget',
      language: 'JavaScript',
      topics: ['widget', 'cli'],
      visibility: 'public',
      stars: 120,
      forks: 15,
      watchers: 8,
      openIssuesAndPullRequests: 4,
      createdAt: '2023-01-01T00:00:00.000Z',
      pushedAt: '2026-12-18T00:00:00.000Z',
      defaultBranch: 'main',
      archived: false,
      fork: false,
      license: { spdxId: 'MIT', name: 'MIT License' },
    },
    activity: {
      recentDays: 90,
      annualDays: 365,
      recentStart: '2026-09-22T12:00:00.000Z',
      annualStart: '2025-12-21T12:00:00.000Z',
      commitsRecent: 12,
      mergedPullRequestsRecent: 3,
      mergedPullRequestsAnnual: 21,
      issuesOpenedRecent: 8,
      issuesClosedRecent: 6,
    },
    releases: {
      publishedAnnual: 4,
      stableAnnual: 3,
      latest: latestRelease,
      latestStable,
      truncated: false,
      checkedCount: 4,
    },
    contributors: { count: 24, available: true, reason: null },
    community: {
      healthPercentage: 88,
      readme: true,
      contributing: true,
      codeOfConduct: true,
      issueTemplate: true,
      pullRequestTemplate: true,
      workflowsCount: 2,
    },
    verification: {
      repositoryApi: 'https://api.github.com/repos/acme/widget',
      searchQueries: [],
      commitsUrl: 'https://api.github.com/repos/acme/widget/commits',
      requestedAs: 'acme/widget',
    },
  };

  return {
    ...base,
    ...overrides,
    repository: { ...base.repository, ...overrides.repository },
    activity: { ...base.activity, ...overrides.activity },
    releases: { ...base.releases, ...overrides.releases },
    contributors: { ...base.contributors, ...overrides.contributors },
    community: { ...base.community, ...overrides.community },
    verification: { ...base.verification, ...overrides.verification },
  };
}
