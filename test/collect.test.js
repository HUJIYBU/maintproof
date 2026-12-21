import assert from 'node:assert/strict';
import test from 'node:test';

import { collectRepository } from '../src/collect.js';
import { GitHubApiError } from '../src/github.js';

function rawRelease(index, { stable = true, publishedAt, draft = false } = {}) {
  return {
    tag_name: `v${index}`,
    name: `v${index}`,
    published_at: publishedAt || new Date(Date.UTC(2026, 10, 1) + index * 1000).toISOString(),
    html_url: `https://github.com/acme/widget/releases/tag/v${index}`,
    draft,
    prerelease: !stable,
  };
}

function fakeClient({
  releasesByPage = [[]],
  nextPages = [],
  contributorsTooLarge = false,
} = {}) {
  const releaseCalls = [];
  const searchQueries = [];
  const commitUrls = [];
  const client = {
    apiBase: 'https://api.github.com',
    async get(path) {
      const url = new URL(path, 'https://api.github.com');
      if (url.pathname === '/repos/acme/widget') {
        return {
          status: 200,
          headers: new Headers(),
          data: {
            full_name: 'acme/widget',
            html_url: 'https://github.com/acme/widget',
            description: 'A small, useful widget.',
            homepage: null,
            language: 'JavaScript',
            topics: [],
            private: false,
            visibility: 'public',
            stargazers_count: 10,
            forks_count: 2,
            subscribers_count: 1,
            open_issues_count: 0,
            created_at: '2025-01-01T00:00:00.000Z',
            pushed_at: '2026-12-20T00:00:00.000Z',
            default_branch: 'main',
            archived: false,
            fork: false,
            license: { spdx_id: 'MIT', name: 'MIT License' },
          },
        };
      }
      if (url.pathname === '/repos/acme/widget/releases') {
        const page = Number(url.searchParams.get('page'));
        releaseCalls.push(page);
        const headers = new Headers();
        if (nextPages.includes(page)) {
          headers.set('link', `<https://api.github.com/repos/acme/widget/releases?page=${page + 1}>; rel="next"`);
        }
        return { status: 200, headers, data: releasesByPage[page - 1] || [] };
      }
      if (url.pathname === '/repos/acme/widget/community/profile') {
        return {
          status: 200,
          headers: new Headers(),
          data: {
            health_percentage: 75,
            files: {
              readme: { name: 'README.md' },
              contributing: {},
              code_of_conduct: {},
              pull_request_template: {},
              license: {},
              issue_template: null,
            },
          },
        };
      }
      if (
        url.pathname === '/repos/acme/widget/contents/.github/workflows' ||
        url.pathname === '/repos/acme/widget/contents/.github/ISSUE_TEMPLATE'
      ) {
        return { status: 200, headers: new Headers(), data: [] };
      }
      throw new Error(`Unexpected GET ${path}`);
    },
    async countPages(path) {
      if (path.includes('/contributors')) {
        if (contributorsTooLarge) {
          throw new GitHubApiError(
            'GitHub API request failed (HTTP 403): The history or contributor list is too large to list contributors for this repository via the API.',
            { status: 403, kind: 'http' },
          );
        }
        return 33;
      }
      if (path.includes('/commits')) {
        commitUrls.push(path);
        return 5;
      }
      throw new Error(`Unexpected count request ${path}`);
    },
    async searchCount(query) {
      searchQueries.push(query);
      return 2;
    },
  };
  return { client, releaseCalls, searchQueries, commitUrls };
}

test('bounds every activity query to the same UTC window and snapshot time', async () => {
  const { client, searchQueries, commitUrls } = fakeClient();
  const asOf = new Date('2026-12-21T23:30:00.000Z');
  const snapshot = await collectRepository(client, {
    owner: 'acme',
    repo: 'widget',
    asOf,
  });

  assert.deepEqual(searchQueries, [
    'repo:acme/widget is:pr is:merged merged:2026-09-22T23:30:00Z..2026-12-21T23:30:00Z',
    'repo:acme/widget is:pr is:merged merged:2025-12-21T23:30:00Z..2026-12-21T23:30:00Z',
    'repo:acme/widget is:issue created:2026-09-22T23:30:00Z..2026-12-21T23:30:00Z',
    'repo:acme/widget is:issue is:closed closed:2026-09-22T23:30:00Z..2026-12-21T23:30:00Z',
  ]);
  const commits = new URL(commitUrls[0], 'https://api.github.com');
  assert.equal(commits.searchParams.get('since'), '2026-09-22T23:30:00.000Z');
  assert.equal(commits.searchParams.get('until'), '2026-12-21T23:30:00.000Z');
  assert.equal(snapshot.activity.recentStart, '2026-09-22T23:30:00.000Z');
  assert.equal(snapshot.activity.annualStart, '2025-12-21T23:30:00.000Z');
  assert.equal(snapshot.collectedAt, '2026-12-21T23:30:00.000Z');
});

test('filters unordered releases by both window bounds and finds the newest from the complete list', async () => {
  const releases = [
    rawRelease('old', { publishedAt: '2024-01-01T00:00:00.000Z' }),
    rawRelease('2.9', { publishedAt: '2026-12-21T12:00:00.000Z' }),
    rawRelease('3.0-pre', { stable: false, publishedAt: '2026-12-01T00:00:00.000Z' }),
    rawRelease('4.0-future', { publishedAt: '2026-12-22T00:00:00.000Z' }),
    rawRelease('2.0', { publishedAt: '2026-11-01T00:00:00.000Z' }),
    rawRelease('2.1', { publishedAt: '2026-12-10T00:00:00.000Z' }),
    rawRelease('0.9', { publishedAt: '2025-12-21T11:59:59.000Z' }),
    rawRelease('draft', { draft: true, publishedAt: '2026-12-01T00:00:00.000Z' }),
  ];
  const { client, releaseCalls } = fakeClient({ releasesByPage: [releases] });
  const snapshot = await collectRepository(client, {
    owner: 'acme',
    repo: 'widget',
    asOf: new Date('2026-12-21T12:00:00.000Z'),
  });

  assert.deepEqual(releaseCalls, [1]);
  assert.equal(snapshot.releases.checkedCount, 7);
  assert.equal(snapshot.releases.publishedAnnual, 4);
  assert.equal(snapshot.releases.stableAnnual, 3);
  assert.equal(snapshot.releases.latest.tagName, 'v2.9');
  assert.equal(snapshot.releases.latestStable.tagName, 'v2.9');
  assert.equal(snapshot.releases.truncated, false);
});

test('paginates releases up to the 1,000-entry API cap and flags lower bounds', async () => {
  let stableCount = 0;
  const pages = Array.from({ length: 10 }, (_, pageIndex) =>
    Array.from({ length: 100 }, (_, itemIndex) => {
      const index = pageIndex * 100 + itemIndex;
      const stable = index % 25 === 0;
      if (stable) stableCount += 1;
      return rawRelease(index + 1, { stable });
    }),
  );
  const { client, releaseCalls } = fakeClient({
    releasesByPage: pages,
    nextPages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  });
  const snapshot = await collectRepository(client, {
    owner: 'acme',
    repo: 'widget',
    asOf: new Date('2026-12-21T12:00:00.000Z'),
  });

  assert.deepEqual(releaseCalls, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(snapshot.releases.truncated, true);
  assert.equal(snapshot.releases.checkedCount, 1000);
  assert.equal(snapshot.releases.publishedAnnual, 1000);
  assert.equal(snapshot.releases.stableAnnual, stableCount);
  assert.equal(snapshot.releases.latest.tagName, 'v1000');
  assert.equal(snapshot.releases.latestStable.tagName, 'v976');
});

test('degrades only the optional contributor count when GitHub refuses a very large list', async () => {
  const { client } = fakeClient({ contributorsTooLarge: true });
  const snapshot = await collectRepository(client, {
    owner: 'acme',
    repo: 'widget',
    asOf: new Date('2026-12-21T12:00:00.000Z'),
  });
  assert.equal(snapshot.contributors.count, null);
  assert.equal(snapshot.contributors.available, false);
  assert.match(snapshot.contributors.reason, /history is too large/);
  assert.equal(snapshot.activity.commitsRecent, 5);
  assert.equal(snapshot.contributors.count, null, 'must not turn a missing list into zero');
});

test('does not silently treat a malformed release page as an empty page', async () => {
  const { client } = fakeClient({ releasesByPage: [{ message: 'gateway returned an object' }] });
  await assert.rejects(
    () =>
      collectRepository(client, {
        owner: 'acme',
        repo: 'widget',
        asOf: new Date('2026-12-21T12:00:00.000Z'),
      }),
    /unexpected release list/,
  );
});
